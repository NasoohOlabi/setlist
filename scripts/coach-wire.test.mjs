import assert from "node:assert/strict";
import test from "node:test";
import { coach, coachBatch, restoreOutbox, selectedCoachModel, today } from "../training.ts";
import { decodeCoach } from "./coach-wire.mjs";

test("queued messages retain the selected model across restarts and retries", async () => {
  const ids = ["gpt-6-luna", "gpt-6.1-terra", "gpt-6.2-sol"];
  for (const model of ids) {
    const saved = restoreOutbox([
      { role: "user", content: "First", pending: { id: "1", state: "sending", model, fast: model === ids[1] } },
      { role: "user", content: "Next", pending: { id: "2", state: "queued", model: ids[0] } },
    ], () => assert.fail());
    assert.equal(saved[0].pending.state, "queued");
    assert.equal(saved[0].pending.retries, 1);
    await coach("fake", coachBatch(saved).context, [], "", async (_, init) => {
      const body = decodeCoach(init);
      assert.equal(body.model, model);
      assert.equal(body.fast, model === ids[1] ? true : undefined);
      assert.deepEqual(body.input.at(-1), { role: "user", content: "First" });
      return Response.json({ output: [{ type: "message", content: [{ text: "OK" }] }] });
    });
  }
  assert.equal(selectedCoachModel("invalid").id, "gpt-6.2-sol");
});

test("small Coach sends include app training guidance and preserve multilingual messages", async () => {
  const message = { role: "user", content: "كم أستريح؟ 🏋️" };
  const events = [];
  await coach(
    "fake",
    [message],
    [],
    "",
    async (url, init) => {
      assert.ok(url.endsWith("/v1/setlist/coach"));
      const body = decodeCoach(init);
      const { trainingGuidance } = JSON.parse(body.input[0].content);
      assert.match(trainingGuidance, /Strength: heavier/);
      assert.match(trainingGuidance, /Endurance: lighter/);
      assert.match(trainingGuidance, /Bodybuilding .*moderate/);
      assert.match(trainingGuidance, /More assisted kg makes lifts easier/);
      assert.equal(body.date, today());
      assert.equal(body.model, "gpt-6.2-sol");
      assert.equal(body.edit, false);
      assert.equal(body.live, false);
      assert.deepEqual(body.input.at(-1), message);
      assert.match(trainingGuidance, /Not sure: .*Cable Jungle/);
      assert.match(trainingGuidance, /Pure Strength linear leg press/);
      assert.doesNotMatch(trainingGuidance, /Rotary Torso|Total Abdominal/);
      assert.ok(init.body.byteLength < 2048);
      return Response.json({
        output: [{ type: "message", content: [{ text: "Rest" }] }],
      });
    },
    undefined,
    [],
    (event) => events.push(event),
  );
  assert.ok(events[0].uploadBytes > 0 && events[0].uploadBytes < 2048);
});

test("tool results, preferences and active plan fit in a small request", async () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({
    data: {
      date: "2026-12-24",
      kind: "strength",
      exercise: "Chest press " + i,
      kg: 20 + i,
      sets: [8, 8, 7],
      notes: "One more set",
      assisted: false,
      efforts: [0, 1, 2].map((n) => ({
        kg: 20 + i,
        started: 1798084800000 + i * 500000 + n * 60000,
        finished: 1798084830000 + i * 500000 + n * 60000,
        restUntil: 1798084890000 + i * 500000 + n * 60000,
      })),
    },
  }));
  const steps = Array.from({ length: 6 }, (_, i) => ({
    id: "s" + i,
    label: "Chest press",
    kind: "sets",
    target: 3,
    repsPerSet: 8,
    restSeconds: 60,
    kg: 10 + i * 5,
    details: "",
  }));
  const plan = { title: "Gym", date: null, steps };
  const messages = [
    { role: "assistant", content: "Ready", plan },
    { role: "user", content: "How much rest?" },
  ];
  await coach(
    "fake",
    messages,
    rows,
    "",
    async (_, init) => {
      const body = decodeCoach(init);
      assert.equal(body.edit, true);
      const context = JSON.parse(body.input[0].content);
      assert.deepEqual(
        context.workoutHistory,
        rows.map((r) => r.data),
      );
      assert.deepEqual(context.savedPreferences, ["Short sessions"]);
      assert.ok(body.input[1].content.includes(JSON.stringify(plan)));
      assert.ok(init.body.byteLength < 3200);
      return Response.json({
        output: [{ type: "message", content: [{ text: "Rest" }] }],
      });
    },
    0,
    ["Short sessions"], undefined, undefined, {}, rows.map(r => r.data),
  );
});
