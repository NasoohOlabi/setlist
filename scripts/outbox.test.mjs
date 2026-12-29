import test from "node:test";
import assert from "node:assert/strict";
import {
  backoff,
  retryableStatus,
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

test("legacy and interrupted sends resume in order after restart", () => {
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
    ["queued", "queued", "queued"],
  );
  assert.equal(recovered[0].pending.editIndex, 3);
  assert.deepEqual(coachBatch(recovered).context, [recovered[0]]);
  assert.deepEqual(
    restoreOutbox(recovered, () => "new"),
    recovered,
  );
});

test("backoff is exponential, honors Retry-After and survives repeated interruptions", () => {
  let p = { id: "one", model: "gpt-6-luna", editIndex: 4, state: "sending" };
  for (const [i, wait] of [2, 4, 8, 16].entries()) {
    p = backoff(p, 1000);
    assert.equal(p.dueAt, 1000 + wait * 1000);
    assert.equal(p.retries, i + 1);
    assert.equal(p.model, "gpt-6-luna");
    assert.equal(p.editIndex, 4);
  }
  assert.equal(backoff(p), undefined);
  const [last] = restoreOutbox([{ pending: { ...p, state: "sending" } }], () => assert.fail());
  assert.equal(last.pending.state, "failed");
  assert.equal(backoff(queued("one").pending, 0, "35").dueAt, 35000);
  assert.equal(backoff(queued("one").pending, 0, new Date(60000).toUTCString()).dueAt, 60000);
  assert.equal(backoff(queued("one").pending, 0, "9999999"), undefined);
  for (const code of [408, 429, 500, 502, 503, 504]) assert.ok(retryableStatus(code));
  for (const code of [400, 401, 403, 413, 422]) assert.ok(!retryableStatus(code));
});
