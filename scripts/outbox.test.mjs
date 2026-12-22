import test from "node:test";
import assert from "node:assert/strict";
import { coachBatch, completeBatch, coach } from "../training.ts";

const queued = (content) => ({ role: "user", content, pending: {} });
test("offline turns survive reload and a late reply preserves new messages", async () => {
  const snapshot = JSON.parse(JSON.stringify([queued("leg day")]));
  await assert.rejects(
    coach("fake", coachBatch(snapshot).context, [], "", async () => {
      throw Error("offline");
    }),
    /offline/,
  );
  const next = queued("three sets");
  const { messages } = completeBatch(snapshot, [...snapshot, next], {
    content: "Ready",
  });
  assert.deepEqual(messages, [
    { role: "user", content: "leg day" },
    { role: "assistant", content: "Ready" },
    next,
  ]);
  assert.deepEqual(
    messages.filter((m) => m.pending),
    [next],
  );
});
test("late replies cannot revert workout changes", () => {
  const original = [{ role: "assistant", content: "plan" }, queued("more")];
  assert.throws(
    () =>
      completeBatch(
        original,
        [{ ...original[0], session: { done: ["a"] } }, original[1]],
        { content: "ok" },
      ),
    /changed/,
  );
});
test("long queues arrive in order without losing turns or merging separate edits", () => {
  const queue = Array.from({ length: 15 }, (_, i) => queued(String(i)));
  queue.push({ ...queued("edit"), pending: { editIndex: 0 } });
  const first = completeBatch(queue, queue, { content: "one" }).messages;
  const second = completeBatch(first, first, { content: "two" }).messages;
  assert.deepEqual(
    second.filter((m) => m.role === "user").map((m) => m.content),
    queue.map((m) => m.content),
  );
  assert.deepEqual(
    second.filter((m) => m.pending),
    [queue.at(-1)],
  );
  assert.equal(coachBatch(second).editIndex, 0);
});
