import test from "node:test";
import assert from "node:assert/strict";
import { coach, completeBatch, widgetValue } from "../training.ts";
import { nowMs } from "../pace.ts";

const first = {
  id: "warm", kind: "timer", label: "Treadmill", target: 300, details: "4 km/h",
  intervals: [{ seconds: 180, label: "4 km/h" }, { seconds: 120, label: "3 km/h" }],
};
const plan = {
  title: "Full-body strength", date: null,
  steps: [first, { id: "lift", kind: "sets", label: "Leg press", target: 3, details: "" },
    { ...first, id: "cool" }],
};
const session = { current: "warm", sets: {}, done: [] };
async function edit(live, content = "Make the first treadmill 10mins on 5.5 kmh") {
  const snapshot = [
    { role: "user", content: "I won't go below 5 km/h" },
    { role: "assistant", content: "Ready", plan, session: live },
    { role: "user", content, pending: { id: "edit", state: "sending", editIndex: 1 } },
  ];
  const reply = await coach("fake", snapshot, [], "", assert.fail, 1);
  return completeBatch(snapshot, snapshot, reply).messages;
}

test("steady treadmill edit replaces slow intervals and preserves other blocks", async () => {
  for (const live of [undefined, session, { ...session, timer: { ...first, value: 225 } }]) {
    const result = (await edit(live)).at(-1);
    assert.equal(result.plan.steps[0].target, 600);
    assert.equal(result.plan.steps[0].details, "5.5 km/h");
    assert.equal(result.plan.steps[0].intervals, undefined);
    assert.deepEqual(result.plan.steps.slice(1), plan.steps.slice(1));
    assert.equal(result.content, "First treadmill updated to 10 min total at 5.5 km/h.");
    if (live?.timer) {
      assert.equal(result.session.timer.until, undefined);
      assert.equal(widgetValue(result.session.timer), 525);
      assert.equal(result.session.timer.intervals, undefined);
    }
  }
});

test("running edit preserves the exact start and discards stale paused value", async () => {
  const until = nowMs() + 180345;
  const live = { ...session, timer: { ...first, until, value: 270 } };
  const result = (await edit(live, "Set first treadmill to 10 minutes at 5.5 km/h")).at(-1);
  assert.equal(result.session.timer.until, until + 300000);
  assert.equal(result.session.timer.value, undefined);
  assert.equal(result.session.timer.details, "5.5 km/h");
  assert.equal(result.session.timer.target, 600);
  assert.equal(result.session.timer.intervals, undefined);
  assert.equal(live.timer.until, until);
});

test("completed, expired, and impossible edits leave history intact and never confirm", async () => {
  for (const live of [
    { ...session, current: "cool", done: ["warm"], timer: plan.steps[2] },
    { ...session, timer: { ...first, until: nowMs() - 10 } },
    { ...session, timer: { ...first, target: 900, value: 210 } },
  ]) {
    const messages = await edit(live);
    assert.equal(messages[1].plan, plan);
    assert.equal(messages[1].session, live);
    assert.equal(messages.at(-1).plan, undefined);
    assert.match(messages.at(-1).content, /unchanged/);
  }
});

test("Coach captions cannot confirm blocked or malformed edits", async () => {
  const messages = [
    { role: "assistant", content: "Ready", plan, session: { ...session, timer: first } },
    { role: "user", content: "Extend my warm-up" },
  ];
  for (const output of [
    [{ type: "message", content: [{ text: "Updated!" }] }],
    ...[plan, {}, { ...plan, steps: [{ ...first, target: 720, intervals: [] }] },
      { ...plan, steps: [{ ...first, target: 720, intervals: undefined }, ...plan.steps.slice(1)] }]
      .map(plan => [{ type: "function_call", name: "plan",
        arguments: JSON.stringify({ mode: "revise", plan, reply: "Updated!" }) }]),
  ]) {
    const reply = await coach("fake", messages, [], "", async () => Response.json({ output }), 0);
    assert.equal(reply.plan, undefined);
    assert.match(reply.content, /unchanged/);
  }
});
