import test from "node:test";
import assert from "node:assert/strict";
import * as Effect from "effect/Effect";
import { transition, recordEvent, elapsed } from "../pace.ts";
import { durableState, requestReply } from "../runtime.ts";
import { completeSet, summary, sessionEvent, entry } from "../training.ts";

const plan = {
  steps: [
    {
      id: "a",
      label: "Press",
      kg: 90,
      kind: "sets",
      target: 2,
      restSeconds: 60,
    },
  ],
};
const initial = { current: "a", date: "2026-12-22", done: [], sets: {} };
test("planned weights prefill and log unless explicitly cleared", () => {
  const v = completeSet(plan, initial, 8, 1000);
  const log = entry.parse(summary(plan, v)[0]);
  assert.equal(log.kg, 90);
  assert.equal(log.efforts[0].kg, 90);
  assert.equal(log.efforts[0].started, undefined);
  const cleared = completeSet(plan, { ...initial, loads: { a: null } }, 8, 1000);
  const blank = entry.parse(summary(plan, cleared)[0]);
  assert.equal(blank.kg, null);
  assert.equal(blank.efforts[0].kg, null);
});
test("timed set, extended rest, skip, restart and reason use persisted clock readings", () => {
  let v = sessionEvent(initial, { type: "start" }, 1000);
  v = sessionEvent(v, { type: "start" }, 5000);
  v = sessionEvent(
    v,
    { type: "reason", text: "Waiting for a spotter" },
    124000,
  );
  v = completeSet(plan, v, 8, 126000);
  v = sessionEvent(v, { type: "extend", ms: 15000 }, 130000);
  assert.equal(v.rest, 201000);
  v = sessionEvent(JSON.parse(JSON.stringify(v)), { type: "skip" }, 151000);
  assert.equal(v.rest, undefined);
  v = sessionEvent(v, { type: "start" }, 160000);
  v = completeSet(plan, { ...v, loads: { a: 42.5 } }, 6, 183000);
  const [a, b] = entry.parse(summary(plan, v)[0]).efforts;
  assert.equal(elapsed(a.started, a.finished), "2:05");
  assert.equal(elapsed(a.finished, a.restEnded), "0:25");
  assert.equal(a.restUntil, 201000);
  assert.equal(a.skipped, true);
  assert.equal(a.reason, "Waiting for a spotter");
  assert.equal(b.reason, undefined);
  assert.equal(b.started, 160000);
  assert.equal(b.kg, 42.5);
  assert.equal(b.restUntil, undefined);
});
test("a late start records actual elapsed rest and keeps target separate", () => {
  const pace = recordEvent(
    undefined,
    0,
    { type: "finish", restSeconds: 30 },
    1000,
  );
  const next = Effect.runSync(
    transition(pace, { type: "start" }, Effect.succeed(51000)),
  );
  assert.equal(next.history[0].restEnded, 51000);
  assert.equal(next.history[0].restUntil, 31000);
  assert.equal(next.history[0].skipped, false);
  assert.equal(pace.history[0].restEnded, undefined);
  assert.deepEqual(recordEvent(next, 1, { type: "undo" }, 53000), {
    history: [],
  });
});
test("a failed SQLite write never publishes a phantom state", () => {
  const events = [];
  const state = durableState(
    () => 1,
    (value) => {
      if (value === 2) throw Error("disk full");
      events.push(value);
    },
  );
  const cancel = state.subscribe(() => events.push(state.get()));
  assert.throws(() => state.commit(2));
  assert.equal(state.get(), 1);
  assert.deepEqual(events, []);
  state.commit(3);
  cancel();
  state.commit(4);
  assert.deepEqual(events, [3, 3, 4]);
});
test("a timed out Coach request aborts its transport", async () => {
  let signal;
  await assert.rejects(
    requestReply((s) => {
      signal = s;
      return new Promise(() => {});
    }, 10),
  );
  assert.equal(signal.aborted, true);
});

test("quick logging never substitutes the target for measured rest", () => {
  const pace = recordEvent(
    undefined,
    0,
    { type: "finish", restSeconds: 30 },
    1000,
  );
  const next = recordEvent(pace, 1, { type: "finish", restSeconds: 0 }, 65000);
  assert.equal(next.history[0].restEnded, undefined);
  assert.equal(next.history[1].started, undefined);
});
