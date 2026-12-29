import { decodeCoach } from "./coach-wire.mjs";
﻿import { freshChat, trackerReadings, withReply, coach } from "../training.ts";
import test from "node:test";
import assert from "node:assert/strict";

test("fresh chat removes previous requests and captions but preserves a live workout", () => {
  const old = [
    { role: "user", content: "private" },
    { role: "assistant", content: "old caption", plan: { title: "old" } },
  ];
  assert.deepEqual(freshChat(old), []);
  const live = {
    role: "assistant",
    content: "private",
    plan: { title: "Gym" },
    session: {
      current: "curl",
      sets: { curl: [{ kg: 20, reps: 3 }] },
      rest: 1234,
    },
  };
  const next = freshChat([...old, live]);
  assert.equal(next.length, 1);
  assert.deepEqual(next[0].session, live.session);
  assert.deepEqual(next[0].plan, live.plan);
  assert.ok(!JSON.stringify(next).includes("private"));
});
test("Coach can propose but cannot approve a memory, including across new chats", async () => {
  const saved = ["Short sessions"];
  const messages = [{ role: "user", content: "Remember I like curls" }];
  const reply = await coach(
    "token",
    messages,
    [],
    "",
    async (_, options) => {
      const request = decodeCoach(options);
      assert.deepEqual(
        JSON.parse(request.input[0].content).savedPreferences,
        saved,
      );
      return Response.json({
        output: [
          {
            type: "function_call",
            name: "propose_memory",
            arguments: JSON.stringify({ note: "Likes curls" }),
          },
        ],
      });
    },
    undefined,
    saved,
  );
  assert.equal(reply.proposedMemory, "Likes curls");
  const chat = withReply(messages, reply);
  assert.equal(chat.at(-1).proposedMemory, undefined);
  assert.deepEqual(freshChat(chat), []);
  assert.deepEqual(saved, ["Short sessions"]);
});
test("review shows actual readings, excluding untouched targets", () => {
  const messages = [
    { kind: "sets", label: "Press", value: 2, target: 5, setReps: [5, 4] },
    { kind: "counter", label: "Curls", value: 3, target: null },
    { kind: "sets", label: "Pull-ups", target: 5 },
    { kind: "timer", label: "Walk", target: 1800 },
  ].map((widget) => ({ widget }));
  assert.deepEqual(trackerReadings(messages), [
    "Press — 2 sets (5, 4 reps)",
    "Curls — 3 reps",
  ]);
});

import { prepareCoach, workoutHistory } from "../coachContext.ts";
import { gunzipSync } from "node:zlib";

test("a new plan retrieves distinct older machine loads without saving log data", async () => {
  const lift = (exercise, kg) => ({data: {
    kind: "strength", date: "2026-12-01", exercise, sets: [8], kg, assisted: false, notes: "private",
  }});
  const rows = [...Array(20).fill(lift("Chest press", 20)), lift("Leg press", 40)];
  const prepare = async (url, init) => {
    assert.ok(url.endsWith("/v1/responses"));
    assert.equal(init.headers["Content-Encoding"], "gzip");
    assert.equal(init.headers.Prefer, "return=minimal");
    const body = JSON.parse(gunzipSync(new Uint8Array(init.body)));
    assert.equal(body.tools[0].name, "workout_history");
    assert.ok(!body.input.includes("Chest press"));
    return Response.json({output: [{type: "function_call", name: "workout_history",
      arguments: JSON.stringify({scope: "plan", before: null, exercises: [], updates: [
        {topic: "goals", value: "Build strength", evidence: "build strength"},
        {topic: "preferences", value: "20 kg", evidence: "20 kg"},
        {topic: "schedule", value: "Weekends", evidence: "imaginary"},
      ]})}]});
  };
  const result = await prepareCoach("token", [{role:"user", content:"I want to build strength. Last time I did 20 kg."}], rows, {}, prepare);
  assert.deepEqual(result.notes, {goals: "Build strength"});
  assert.deepEqual(result.history.map(x => x.kg), [20, 40]);
  assert.ok(!JSON.stringify(result.history).includes("private"));
  const next = await prepareCoach("token", [{role:"user", content:"Hi"}], rows, result.notes, async () => Response.json({output:[]}));
  assert.deepEqual(next.notes, result.notes);
  assert.deepEqual(next.history, []);
  assert.deepEqual(workoutHistory(rows, {scope:"none"}), []);
  assert.deepEqual(workoutHistory(rows, {scope:"specific", exercises:["leg press"]}).map(x => x.kg), [40]);
});

test("routine English and Arabic turns select history on the phone and keep approved context", async () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ data: {
    date: "2026-12-01", kind: "strength", exercise: "Chest press", assisted: false, kg: 22 + i, sets: [8], notes: "",
  }}));
  rows.push({ data: { ...rows[0].data, exercise: "Leg press", kg: 60 } });
  let requests = 0, reads = 0;
  const notes = { goals: "Build strength" };
  const ask = content => prepareCoach("token", [{ role: "user", content }], () => { reads++; return rows; }, notes,
    async () => { requests++; return Response.json({ output: [] }); });
  for (const prompt of ["Why is that?", "شكراً", "Is that for all three sets?", "ليش؟"]) {
    assert.deepEqual(await ask(prompt), { notes, history: [] });
  }
  assert.equal(reads, 0);
  for (const prompt of ["Plan a strength workout", "Give me a workout for today", "I want to work out today", "بدي تمرين كامل اليوم"]) {
    const result = await ask(prompt);
    assert.deepEqual(result.history.map(row => row.kg), [22, 60]);
    assert.deepEqual(result.notes, notes);
  }
  assert.deepEqual((await ask("How much for leg press?")).history.map(row => row.kg), [60]);
  assert.equal((await ask("How many reps today?")).history.length, 12);
  assert.equal((await ask("كم أستريح؟")).history.length, 12);
  assert.equal(requests, 0);
});

test("date-specific history and durable preferences still use a bounded, reusable lookup", async () => {
  for (const content of ["Compare curls before 2026-11-01", "My new goal is endurance", "I always work out on Sundays", "هدفي دائماً بناء العضلات"]) {
    let calls = 0;
    const cache = {}, events = [];
    async function lookup(_, init) {
      calls++;
      assert.equal(init.signal.aborted, false);
      assert.ok(init.body.byteLength < 1300);
      return Response.json({ output: [{ type: "function_call", name: "workout_history",
        arguments: JSON.stringify({ scope: "none", before: null, exercises: [], updates: [] }) }] });
    }
    const messages = [{ role: "user", content, pending: { id: "request" } }];
    for (let n = 0; n < 2; n++) {
      const result = await prepareCoach("token", messages, [], {}, lookup, { cache, record: event => events.push(event) });
      assert.deepEqual(result.history, []);
    }
    assert.equal(calls, 1);
    assert.equal(events[0].stage, "lookup");
    assert.equal(events[0].status, 200);
    assert.ok(!JSON.stringify(events).includes(content));
    messages[0].pending.id = "different";
    await prepareCoach("token", messages, [], {}, lookup, { cache });
    assert.equal(calls, 2);
  }
});

test("a slow optional lookup cannot hold up Coach or swallow sign-out", async () => {
  const messages = [{ role: "user", content: "Remember my new goal is endurance" }];
  const options = { timeoutMs: 20 };
  let aborted = false;
  const prepared = await prepareCoach("token", messages, [], {}, (_, init) => new Promise((_, reject) => {
    init.signal.addEventListener("abort", () => { aborted = true; reject(Error("timeout")); });
  }), options);
  assert.ok(aborted);
  assert.deepEqual(prepared.history, []);
  await assert.rejects(prepareCoach("token", messages, [], {}, async () => new Response("", {status:401})), /Sign in/);
});

test("a failed lookup falls back to bounded summaries and avoids another lookup on retry", async () => {
  const recent = Array.from({ length: 15 }, (_, i) => ({ data: {
    date: "2026-12-01", kind: "strength", exercise: "Chest press", kg: 20 + i, sets: [10, 9],
    notes: "unrelated".repeat(400), efforts: [{ kg: 20 + i, started: 1798084800000, finished: 1798084830000 }],
  } }));
  const messages = [{ role: "user", content: "Compare this with last week", pending: { id: "retry" } }];
  const cache = {};
  let requests = 0;
  for (let i = 0; i < 2; i++) {
    const result = await prepareCoach("token", messages, () => assert.fail("full journal read"), {}, async () => {
      requests++;
      return new Response("", {status: 503});
    }, { recent, cache });
    assert.equal(result.history.length, 12);
    assert.deepEqual(result.history[0].sets, [10, 9]);
    assert.equal(result.history[0].kg, 20);
    assert.doesNotMatch(JSON.stringify(result), /unrelated|1798084800000/);
  }
  assert.equal(requests, 1);
});
