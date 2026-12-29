import test from "node:test";
import assert from "node:assert/strict";
import { workoutSchedule, restSchedule } from "../floating.ts";

const step = { id: "run", label: "Treadmill", kind: "timer" };
const plan = { steps: [step] };
const timer = { ...step, until: 900000, intervals: [
  { seconds: 120, label: "5 km/h easy walk" },
  { seconds: 660, label: "5.5 km/h brisk walk" },
  { seconds: 120, label: "5 km/h slower walk" },
] };
const session = { current: "run", sets: {}, done: [], timer };

test("floating intervals use the same deadline after suspension, pause and revisions", () => {
  const snapshot = workoutSchedule(plan, session);
  assert.deepEqual(snapshot.rows.map(row => row.end), [120000, 780000, 900000]);
  const now = 900000 - 548000;
  const current = snapshot.rows.find(row => row.end > now);
  assert.equal(current.label, "5.5 km/h brisk walk");
  assert.equal(current.end - now, 428000);
  const withTimer = changes => workoutSchedule(plan, { ...session, timer: { ...timer, ...changes } });
  assert.equal(withTimer({ until: undefined, value: 548 }), undefined);
  assert.equal(withTimer({ until: 950000 }).rows[1].end, 830000);
  assert.deepEqual(withTimer({ intervals: undefined }).rows, [{ label: "Treadmill", end: 900000 }]);
  assert.equal(withTimer({ finished: true }), undefined);
});

test("rest extensions replace deadlines, skip and workout exit clear the schedule", () => {
  const lift = { steps: [{ id: "a", label: "Press", kind: "sets" }] };
  const rest = { current: "a", sets: { a: [{}] }, rest: 60000, done: [] };
  assert.deepEqual(workoutSchedule(lift, rest), restSchedule(60000, "Press", 2));
  assert.equal(workoutSchedule(lift, { ...rest, rest: 75000 }).done, "Set 2 · Press");
  assert.equal(workoutSchedule(lift, { ...rest, rest: 75000 }).rows[0].end, 75000);
  for (const change of [{ rest: undefined }, { review: true }, { done: ["a"] }, { current: "b" }])
    assert.equal(workoutSchedule(lift, { ...rest, ...change }), undefined);
  assert.equal(workoutSchedule(), undefined);
});
