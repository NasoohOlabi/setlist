import test from "node:test";
import assert from "node:assert/strict";
import { identifyGuide, stackDiagrams } from "../guides.ts";
import { withReply } from "../training.ts";

test("rotary press distinguishes the stack and excludes linear sleds", () => {
  for (const name of ["Pure Strength Leg Press", "Leg press (plate-loaded)", "MG5000"])
    assert.equal(identifyGuide(name), "rotaryPress");
  for (const name of ["Pure Strength Linear Leg Press", "45\u00b0 plate-loaded leg press", "Leg press sled"])
    assert.equal(identifyGuide(name, false, "rotaryPress"), undefined);
  assert.equal(identifyGuide("Horizontal leg press", false, "rotaryPress"), "legPress");
  assert.ok(!stackDiagrams.includes("rotaryPress"));
});

for (const rotary of [true, false]) {
  const labels = ["Rotary leg press", "Horizontal leg press"];
  if (rotary) labels.reverse();
  test("Coach clears carried kg switching to " + labels[1], () => {
    const step = { id: "p", kind: "sets", label: labels[0], kg: 55 };
    const plan = { title: "Legs", steps: [step] };
    const session = { current: "p", done: [], sets: {}, loads: { p: 65, other: 12 } };
    const revise = () => withReply([{ role: "assistant", content: "", plan, session }], {
      replaces: 0, content: "", plan: { ...plan, steps: [{ ...step, label: labels[1] }] },
    }).at(-1);
    const result = revise();
    assert.equal(result.plan.steps[0].kg, undefined);
    assert.deepEqual(result.session.loads, { other: 12 });
    assert.equal(session.loads.p, 65);
    session.sets.p = [{ reps: 8, kg: 65 }];
    const preserved = revise();
    assert.equal(preserved.plan.steps[0].label, step.label);
    assert.equal(preserved.plan.steps[0].kg, 55);
    assert.equal(preserved.session.loads.p, 65);
  });
}
