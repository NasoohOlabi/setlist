import test from "node:test";
import assert from "node:assert/strict";
import { coach, endWorkout, workoutRequest, withReply } from "../training.ts";

const active = {
  role: "assistant", content: "Ready",
  plan: { title: "Walk", steps: [] },
  session: { current: "walk", done: [], sets: {}, rest: 123,
    timer: { kind: "timer", until: Date.now() + 60000, target: 60 } },
};
const tracker = { role: "assistant", content: "Timer", widget: { until: 123 } };

test("Coach recognizes direct workout commands", () => {
  for (const text of ["Stop it", "Can you cancel or delete the workout I'm not actually in the gym right now", "Delete my active workout"])
    assert.ok(workoutRequest(text));
  for (const text of ["Don't stop it", "Stop the timer", "Delete yesterday's workout"])
    assert.equal(workoutRequest(text), false);
});

test("ending a session preserves other cards and rejects a stale target", () => {
  const messages = [active, tracker];
  const review = endWorkout(messages, active, "review");
  assert.ok(review[0].session.review);
  assert.equal(review[0].session.timer.until, undefined);
  assert.ok(review[0].session.timer.value > 0);
  assert.equal(review[0].session.rest, undefined);
  assert.throws(() => endWorkout(review, active, "delete"));
  for (const choice of ["discard", "delete"]) {
    const result = endWorkout(messages, active, choice);
    assert.equal(result[0].session, undefined);
    assert.equal(result[0].plan, choice === "discard" ? active.plan : undefined);
    assert.equal(result[1], tracker);
  }
});

test("model can only propose ending a live session", async () => {
  const request = async () => Response.json({
    output: [{ type: "message", content: [{ text: "[MANAGE_WORKOUT]" }] }],
  });
  const reply = await coach("fake", [active], [], "", request);
  assert.equal(reply.manageWorkout, true);
  const messages = withReply([active], reply);
  assert.equal(messages[0], active);
  assert.equal(messages[1].manageWorkout, undefined);
  assert.equal((await coach("fake", [{role:"user", content:"Stop"}], [], "", request)).manageWorkout, undefined);
});
