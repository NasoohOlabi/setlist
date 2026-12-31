import test from "node:test";
import assert from "node:assert/strict";
import { workoutSchedule, restSchedule, trackerSchedule } from "../floating.ts";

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
  assert.equal(current.start, 120000);
  assert.ok(!JSON.stringify(snapshot).includes("km/h"));
  assert.equal(current.end - now, 428000);
  const withTimer = changes => workoutSchedule(plan, { ...session, timer: { ...timer, ...changes } });
  assert.deepEqual(withTimer({ until: undefined, value: 548 }), { kind: "Paused", paused: 548 });
  assert.equal(withTimer({ until: 950000 }).rows[1].end, 830000);
  assert.deepEqual(withTimer({ intervals: undefined, target: 900 }).rows, [{ start: 0, end: 900000 }]);
  assert.equal(withTimer({ finished: true }).kind, "Workout");
});

test("rest survives expiry and switches to elapsed set time only on explicit start", () => {
  const lift = { steps: [{ id: "a", label: "Press", kind: "sets" }] };
  const last = { finished: 10000, restUntil: 60000 };
  const rest = { current: "a", sets: { a: [{}] }, rest: 60000, done: [], pace: { a: { history: [last] } } };
  assert.deepEqual(workoutSchedule(lift, rest), restSchedule(60000, 10000));
  assert.deepEqual(workoutSchedule(lift, { ...rest, rest: 75000 }), restSchedule(75000, 10000));
  const idle = { ...rest, rest: undefined, pace: { a: { history: [{ ...last, restEnded: 42000 }] } } };
  assert.deepEqual(workoutSchedule(lift, idle), { kind: "Between sets", since: 42000 });
  idle.pace.a.started = 47000;
  assert.deepEqual(workoutSchedule(lift, idle), { kind: "Set", since: 47000 });
  for (const change of [{ review: true }, { done: ["a"] }, { current: "b" }])
    assert.equal(workoutSchedule(lift, { ...rest, ...change }), undefined);
  assert.equal(workoutSchedule(), undefined);
});

test("quick tracker follows active sets and stops on completion or reset", () => {
  const active = { sets: [5], target: "2", until: 0, pace: { history: [{ finished: 100 }] } };
  assert.deepEqual(trackerSchedule({ ...active, until: 60100 }), restSchedule(60100, 100));
  assert.equal(trackerSchedule(active).since, 100);
  assert.equal(trackerSchedule({ ...active, sets: [5, 5] }), undefined);
  assert.equal(trackerSchedule({ sets: [], until: 0 }), undefined);
});
