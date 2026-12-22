import test from "node:test";
import assert from "node:assert/strict";
import {
  identify,
  completeSet,
  summary,
  withReply,
  advance,
  entry,
  coach,
} from "../training.ts";
const p = identify({
  title: "Gym",
  date: null,
  steps: [
    {
      kind: "sets",
      label: "Chest press",
      kg: 50,
      target: 5,
      repsPerSet: 5,
      details: "",
    },
    { kind: "counter", label: "Curls", target: null, details: "" },
  ],
});
const v = { current: p.steps[0].id, date: "2026-12-20", done: [], sets: {} };
test("changing weight during rest preserves each set, advances and logs only completed work", () => {
  let s = completeSet(p, { ...v, loads: { [v.current]: 50 } }, 5, 1000);
  assert.equal(s.rest, 61000);
  const edited = withReply(
    [{ role: "assistant", content: "", session: s, plan: p }],
    {
      replaces: 0,
      content: "",
      plan: { ...p, steps: [{ ...p.steps[0], kg: 40 }, p.steps[1]] },
    },
  ).at(-1);
  assert.equal(edited.session.rest, 61000);
  assert.equal(edited.session.loads[v.current], 50);
  s = { ...edited.session, loads: { [v.current]: 40 } };
  for (let i = 0; i < 4; i++) s = completeSet(edited.plan, s, 5);
  assert.equal(s.current, p.steps[1].id);
  assert.equal(s.rest, undefined);
  const log = summary(edited.plan, s);
  assert.equal(log.length, 1);
  assert.match(entry.parse(log[0]).notes, /50 kg.*40 kg/);
  s = completeSet(edited.plan, s, 3);
  assert.ok(s.review);
  assert.equal(summary(p, s).length, 2);
});
test("improvisation keeps completed exercises and keeps workout edits on the live plan", async () => {
  const s = advance(p, v);
  const messages = [
    { role: "assistant", content: "", plan: p, session: s },
    { role: "user", content: "5x5 crunches 30kg with timer" },
  ];
  const reply = await coach("token", messages, [], "", async (_, options) => {
    const req = JSON.parse(options.body);
    assert.deepEqual(
      req.tools.map((t) => t.name),
      ["propose_memory", "plan"],
    );
    assert.equal(JSON.parse(req.input[0].content).session.current, s.current);
    return Response.json({
      output: [
        {
          type: "function_call",
          name: "plan",
          arguments: JSON.stringify({
            mode: "revise",
            focusId: "abs",
            plan: {
              ...p,
              steps: [
                {
                  id: "abs",
                  kind: "sets",
                  label: "Crunches",
                  target: 5,
                  repsPerSet: 5,
                  kg: 30,
                  restSeconds: 60,
                },
              ],
            },
          }),
        },
      ],
    });
  });
  const result = withReply(messages, reply).at(-1);
  assert.equal(result.session.current, "abs");
  assert.equal(result.plan.steps.length, 3);
  assert.equal(completeSet(result.plan, result.session, 5, 0).rest, 60000);
});
