import test from "node:test";
import assert from "node:assert/strict";
import {
  coachBatch,
  completeBatch,
  coach,
  restoreOutbox,
} from "../training.ts";

const queued = (content) => ({
  role: "user",
  content,
  pending: { id: content, state: "queued" },
});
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
  const manual = {
    role: "assistant",
    content: "Manual workout",
    session: { done: [] },
  };
  assert.throws(
    () => completeBatch(original, [...original, manual], { content: "ok" }),
    /changed/,
  );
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
  queue.push({
    ...queued("edit"),
    pending: { id: "edit", state: "queued", editIndex: 0 },
  });
  let second = queue;
  for (let i = 0; i < 15; i++) {
    const { context } = coachBatch(second);
    assert.deepEqual(
      context.filter((m) => m.pending),
      [queue[i]],
    );
    second = completeBatch(second, second, { content: "reply" }).messages;
  }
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

test("legacy and interrupted sends wait for manual retry after restart", () => {
  const recovered = restoreOutbox(
    [
      { ...queued("old"), pending: { editIndex: 3 } },
      { ...queued("sent"), pending: { id: "sent", state: "sending" } },
      queued("next"),
    ],
    () => "legacy",
  );
  assert.deepEqual(
    recovered.map((m) => m.pending.state),
    ["failed", "failed", "queued"],
  );
  assert.equal(recovered[0].pending.editIndex, 3);
  assert.deepEqual(coachBatch(recovered).context, [queued("next")]);
  assert.deepEqual(
    restoreOutbox(recovered, () => "new"),
    recovered,
  );
});
