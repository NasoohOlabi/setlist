import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { coachExport } from "../coachExport.ts";

test("device calendar days span DST and preserve tied replies in storage order", t => {
  const prior = process.env.TZ;
  process.env.TZ = "America/New_York";
  t.after(() => prior === undefined ? delete process.env.TZ : process.env.TZ = prior);
  const start = Date.parse("2026-03-08T05:00Z");
  const end = Date.parse("2026-03-09T04:00Z");
  const chat = [end, end - 1, start - 1, start, start, undefined].map((at, i) =>
    ({ role: "user", at, content: String(i) }));
  const data = coachExport("2026-03-08", chat, chat);
  assert.deepEqual(data.messages.map(m => m.content), ["3", "4", "1"]);
  assert.deepEqual(data.events.map(e => e.at), [start, start, end - 1]);
});

test("export only selected chat fields and redact common pasted keys", () => {
  const at = new Date(2026, 6, 1, 12).getTime();
  const data = coachExport("2026-07-01", [{
    role: "user", at, content: 'hello 🔥 Bearer SECRET token=SECRET {"password":"SECRET"} sk-SECRET123456',
    photo: "SECRET", audio: ["SECRET"], photoDescription: "SECRET", session: { current: "SECRET" },
    pending: { id: "p", state: "failed", error: "SECRET" },
    widget: { kind: "timer", label: "Rest", target: 60, alertId: "SECRET" },
    plan: { title: "Test", steps: [{ label: "Row", kg: 5, details: "SECRET" }] },
  }], [{ at, messageId: "p", stage: "failed", reason: "http", status: 401, extra: "SECRET" }]);
  assert.doesNotMatch(JSON.stringify(data), /SECRET/);
  assert.match(data.messages[0].content, /hello 🔥/);
  assert.equal(data.messages[0].plan.steps[0].kg, 5);
  assert.equal(data.messages[0].widget.target, 60);
  assert.equal(data.events[0].status, 401);
});

test("host requires an explicit serial and a single date argument", () => {
  for (const args of [[], ["-d"], ["serial", "today;id"], ["serial", "today", "--all"]]) {
    const result = spawnSync(process.execPath, ["scripts/coach-chat.mjs", ...args]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout.length, 0);
  }
});
