import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gunzipSync, inflateSync } from "node:zlib";
import test from "node:test";
import { coach, coachDictionary, describePhoto } from "../training.ts";

const digest = async text => createHash("sha256").update(text).digest("hex").slice(0, 32);
const turn = (content, id) => ({ role: "user", content, pending: { id, state: "sending" } });
const reply = { output: [{ type: "message", content: [{ text: "استرح قليلاً" }] }] };
const stream = (lines = [reply]) => new Response("\n" + lines.map(line => JSON.stringify(line) + "\n").join(""), {
  headers: { "Content-Type": "application/x-ndjson" },
});
const history = Array.from({ length: 15 }, (_, i) => ({
  data: { date: "2026-12-24", kind: "strength", exercise: "Chest press " + i,
    kg: 20 + i, sets: [8, 8, 7], notes: "One more set", assisted: false,
    efforts: [0, 1, 2].map(n => ({
      kg: 20 + i, started: 1798084800000 + i * 500000 + n * 60000,
      finished: 1798084830000 + i * 500000 + n * 60000,
      restUntil: 1798084890000 + i * 500000 + n * 60000,
    })) },
}));
const ask = (messages, request, link, events = []) =>
  coach("fixture", messages, history, "Evenings", request, undefined, ["Short sessions"],
    e => events.push(e), undefined, {}, undefined, link);

test("a full journal follow-up sends only differences without losing context", async () => {
  const events = [], progress = [];
  const link = { digest, progress: value => progress.push(value) };
  const first = turn("How many reps today?", "id-1");
  let previous, id;
  const result = await ask([first], async (_, init) => {
    previous = gunzipSync(new Uint8Array(init.body));
    assert.ok(init.body.byteLength < 2250, String(init.body.byteLength));
    id = init.headers["Setlist-Turn"];
    assert.match(id, /^[a-f0-9]{32}$/);
    return stream(["استرح", reply]);
  }, link, events);
  assert.equal(result.content, "استرح قليلاً");
  assert.ok(progress.some(p => p.text === "استرح"));
  const messages = [{ role: "user", content: first.content }, { role: "assistant", ...result }, turn("Why? 🏋️", "id-2")];
  await ask(messages, async (_, init) => {
    assert.equal(init.headers["Content-Encoding"], "deflate");
    assert.equal(init.headers["Setlist-Base"], id);
    assert.notEqual(init.headers["Setlist-Turn"], id);
    assert.ok(init.body.byteLength < 220, String(init.body.byteLength));
    const decoded = JSON.parse(inflateSync(new Uint8Array(init.body), { dictionary: previous }));
    assert.deepEqual(JSON.parse(decoded.input[0].content).recent, history.map(r => r.data));
    assert.deepEqual(decoded.input.slice(1), messages.map(({ role, content }) => ({ role, content })));
    return stream();
  }, link, events);
  assert.equal(events.at(-1).encoding, "deflate");
  assert.ok(events.at(-1).decodedReplyBytes > 0);
  assert.doesNotMatch(JSON.stringify(events), /Evenings|استرح|Short sessions|press|fixture/);
});

test("short clarifications keep the prescription without retransmitting the machine catalog", async () => {
  const active = { role: "assistant", content: "Try three sets.", plan: { title: "Today", steps: [
    { kind: "sets", label: "Rows", id: "a", target: 3, repsPerSet: 8, kg: 5, details: "" },
  ] }, session: { date: "2026-12-24", current: "a", sets: { a: [{kg:5,reps:7}] }, done: [] } };
  for (const [question, brief] of [
    ["Can you explain that?", true], ["ليش هيك؟", true], ["Is that per set?", true],
    ["Why not replace it with a leg press?", false], ["Is that machine available?", false],
    ["Can this be a shorter plan?", false], ["ليش ما نبدل الجهاز؟", false],
    ["How long should I rest between sets?", true], ["كم تكرار اليوم؟", true],
    ["How many reps on the other machine?", false], ["How many reps should I do per set?", true],
    ["Can that stop now?", false], ["هل هذا خلص؟", false],
  ]) {
    await coach("fixture", [active, turn(question, "id")], [], "Evenings", async (_, init) => {
      const request = JSON.parse(gunzipSync(new Uint8Array(init.body)));
      const context = JSON.parse(request.input[0].content);
      assert.deepEqual(context.session, active.session);
      assert.equal(context.profile, "Evenings");
      assert.match(request.input[1].content, /activePlan/);
      assert.match(context.trainingGuidance, /More assisted kg makes lifts easier/);
      assert.equal(context.trainingGuidance.includes("Cable Jungle"), !brief, question);
      if (brief) {
        assert.ok(init.body.byteLength < 800, String(init.body.byteLength));
        assert.match(context.trainingGuidance, /No new equipment, plan changes or implied completion/);
      } else assert.match(context.trainingGuidance, /\[MANAGE_WORKOUT\]/);
      return Response.json(reply);
    }, undefined, [], () => {}, undefined, {}, [], { digest, progress() {} });
  }
});

test("a running timer uses the first attempt's clock on retries even after midnight", async () => {
  const contextAt = Date.parse("2026-12-10T20:59:55Z");
  const prompt = turn("Can I take a break?", "retry-1");
  prompt.pending.contextAt = contextAt;
  const timer = { role: "assistant", content: "Rest",
    widget: { kind: "timer", label: "Rest", target: 120, until: contextAt + 47_000 } };
  await ask([timer, prompt], async (_, init) => {
    const body = JSON.parse(gunzipSync(new Uint8Array(init.body)));
    assert.equal(body.date, "2026-12-10");
    assert.match(body.input[1].content, /"current":47/);
    assert.match(body.input[1].content, /"running":true/);
    return Response.json(reply);
  }, { digest, progress() {} });
});

test("live progress retains actual loads and rest durations without duplicating set data or clock stamps", async () => {
  const start = 1_798_084_800_000;
  const parts = [{ kg: 5, reps: 6 }, { kg: 0, reps: 3 }];
  const active = { role: "assistant", content: "Ready", session: {
    current: "x", done: [], sets: { x: [{ kg: 0, reps: 5 }, { reps: 9, parts }, { reps: 3 }] },
    pace: { x: { started: start + 140_000, parts: [{ kg: 3, reps: 4 }], history: [
      { kg: 0, started: start, finished: start + 36_000, restUntil: start + 96_000,
        restEnded: start + 69_000, skipped: true, reason: "Changed grip" },
      { kg: null, parts: structuredClone(parts), finished: start + 100_000 },
      { kg: 2, finished: start + 132_000 },
    ] } },
  } };
  const before = structuredClone(active);
  await ask([active, turn("How many more?", "x")], async (_, init) => {
    const body = JSON.parse(gunzipSync(new Uint8Array(init.body)));
    const { session } = JSON.parse(body.input[0].content);
    assert.deepEqual(session.sets, active.session.sets);
    assert.equal(session.pace.x.started, start + 140_000);
    assert.deepEqual(session.pace.x.parts, active.session.pace.x.parts);
    assert.deepEqual(session.pace.x.history, [
      { workSeconds: 36, restTargetSeconds: 60, restSeconds: 33, skipped: true, reason: "Changed grip" },
      {}, { kg: 2 },
    ]);
    assert.deepEqual(active, before);
    return Response.json(reply);
  }, { digest, progress() {} });
});

test("legacy Kestrel receives plain gzip in one round trip per message", async () => {
  const link = { digest, progress() {} };
  let calls = 0;
  const request = async (_, init) => {
    calls++;
    assert.equal(init.headers["Content-Encoding"], "gzip");
    assert.equal(init.headers["Setlist-Base"], undefined);
    return Response.json(reply);
  };
  await ask([turn("First", "1")], request, link);
  await ask([turn("Next", "2")], request, link);
  assert.equal(calls, 2);
});

test("a new chat can use the confirmed public dictionary without a personal history or a probe", async () => {
  const advertised = "v" + (await digest(coachDictionary)).slice(0, 12);
  let saved;
  const newChat = () => ({ digest, progress() {}, supported: saved, remember: value => { saved = value; } });
  const first = turn("What should I train today?", "id-1");
  let raw;
  await ask([first], async (_, init) => {
    raw = gunzipSync(new Uint8Array(init.body));
    const response = stream();
    response.headers.set("Setlist-Dictionary", advertised);
    return response;
  }, newChat());
  assert.equal(saved, advertised);
  await ask([first], async (_, init) => {
    assert.equal(init.headers["Setlist-Base"], advertised);
    assert.equal(init.headers["Content-Encoding"], "deflate");
    assert.ok(init.body.byteLength < 900, String(init.body.byteLength));
    assert.deepEqual(inflateSync(new Uint8Array(init.body), { dictionary: Buffer.from(coachDictionary) }), raw);
    return stream();
  }, newChat());
  saved = "v000000000000";
  await ask([first], async (_, init) => {
    assert.equal(init.headers["Content-Encoding"], "gzip");
    return Response.json(reply);
  }, newChat());
  assert.equal(saved, undefined);
});

test("returning to planning after a brief reply reuses the smaller public base", async () => {
  const advertised = "v" + (await digest(coachDictionary)).slice(0, 12);
  const link = { digest, progress() {}, supported: advertised };
  const first = { role: "assistant", content: "Try three sets." };
  const followup = turn("Can you explain?", "q");
  await coach("fixture", [first, followup], [], "", async () => stream(),
    undefined, [], () => {}, undefined, {}, [], link);
  await coach("fixture", [first, followup, first, turn("Give me a workout", "plan")], [], "", async (_, init) => {
    assert.equal(init.headers["Setlist-Base"], advertised);
    const body = JSON.parse(inflateSync(new Uint8Array(init.body), { dictionary: Buffer.from(coachDictionary) }));
    assert.match(JSON.parse(body.input[0].content).trainingGuidance, /Cable Jungle/);
    assert.ok(init.body.byteLength < 300);
    return stream();
  }, undefined, [], () => {}, undefined, {}, [], link);
});

test("split UTF-8 previews and heartbeats never leak model events or become a finished card", async () => {
  const updates = [], events = [];
  const link = { digest, progress: value => updates.push(value) };
  const encoded = Buffer.from('\n"خُذ"\n\n" وقتك"\n{"card":"plan"}\n' + JSON.stringify(reply) + '\n');
  const result = await ask([turn("أكمل", "1")], async () => new Response(new ReadableStream({
    start(controller) {
      for (const byte of encoded) controller.enqueue(new Uint8Array([byte]));
      controller.close();
    },
  }), { headers: { "Content-Type": "application/x-ndjson; charset=UTF-8" } }), link, events);
  assert.equal(result.content, "استرح قليلاً");
  assert.deepEqual(updates.map(value => value.text ?? value.phase), ["thinking", "خُذ", "خُذ وقتك", "plan"]);
  assert.equal(events.at(-1).decodedReplyBytes, encoded.length);
  assert.ok(events.at(-1).previewMs >= 0);
  assert.doesNotMatch(JSON.stringify(events), /خُذ|أكمل|استرح|وقتك/);
});

test("bad framing fails once and incomplete generation reports the model status", async () => {
  const events = [], link = { digest, progress() {} };
  const first = turn("test", "1");
  await assert.rejects(ask([first], async () => stream([{ error: 422 }]), link, events), e => e.status === 422);
  assert.equal(events.at(-1).status, 422);
  await assert.rejects(ask([first], async () => new Response("broken"), link, events));
  assert.deepEqual(events.at(-1), { stage: "invalid", reason: "json" });
});

test("a silent mobile connection is released after missing several heartbeats", async t => {
  const link = { digest, progress() {} };
  let cancelled = false;
  const response = new Response(new ReadableStream({
    start(c) { c.enqueue(Buffer.from("\n")); },
    cancel() { cancelled = true; },
  }), { headers: { "Content-Type": "application/x-ndjson" } });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const result = ask([turn("Help", "1")], async () => response, link);
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(12_000);
  assert.equal(cancelled, false);
  t.mock.timers.tick(4_000);
  await assert.rejects(result, e => e.status === 0);
  assert.ok(cancelled);
});

test("a missing base or gateway rollback gets exactly one full send, never a speculative retry", async () => {
  for (const status of [409, 415, 401, 429, 502]) {
    const link = { digest, progress() {} };
    await ask([turn("First", "1")], async () => stream(), link);
    const calls = [];
    const result = ask([turn("Next", "2")], async (_, init) => {
      calls.push(init);
      return calls.length === 1 ? new Response("", { status }) : Response.json(reply);
    }, link);
    if (status === 409 || status === 415) {
      await result;
      assert.equal(calls.length, 2);
      assert.equal(calls[1].headers["Content-Encoding"], "gzip");
      assert.equal(calls[1].headers["Setlist-Turn"], calls[0].headers["Setlist-Turn"]);
      assert.equal(calls[1].headers["Setlist-Base"], undefined);
    } else {
      await assert.rejects(result);
      assert.equal(calls.length, 1);
    }
    assert.equal(calls[0].headers["Content-Encoding"], "deflate");
  }
});

test("interrupted previews never become replies and retransmissions identify the same turn", async () => {
  const link = { digest, progress() {} };
  const calls = [];
  const request = async (_, init) => {
    calls.push(init);
    if (calls.length === 1) return stream(["Partial"]);
    return stream();
  };
  const messages = [turn("Question", "same")];
  await assert.rejects(ask(messages, request, link), e => e.status === 0);
  assert.equal((await ask(messages, request, link)).content, "استرح قليلاً");
  await ask([turn("Changed context", "same")], request, link);
  assert.equal(calls[0].headers["Setlist-Turn"], calls[1].headers["Setlist-Turn"]);
  assert.notEqual(calls[1].headers["Setlist-Turn"], calls[2].headers["Setlist-Turn"]);
  assert.ok(calls[1].body.byteLength < 200);
  await assert.rejects(ask(messages, async () => stream([{ error: 429 }]), link), e => e.status === 429);
});

test("photo uploads shed base64 overhead, request minimal results and preserve every JPEG byte", async () => {
  const pixels = Buffer.alloc(128 * 1024);
  for (let offset = 0; offset < pixels.length; offset += 32)
    createHash("sha256").update(String(offset)).digest().copy(pixels, offset);
  const image = "data:image/jpeg;base64," + pixels.toString("base64");
  const description = await describePhoto("test", image, async (_, init) => {
    assert.equal(init.headers.Prefer, "return=minimal");
    assert.equal(init.headers["Content-Encoding"], "gzip");
    const body = JSON.parse(gunzipSync(new Uint8Array(init.body)));
    assert.equal(body.input[0].content[0].image_url, image);
    assert.ok(init.body.byteLength < image.length * 0.80);
    return Response.json({ status: "completed", ...reply });
  });
  assert.equal(description, "استرح قليلاً");
});
