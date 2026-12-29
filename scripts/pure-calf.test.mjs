import test from "node:test";
import assert from "node:assert/strict";
import { calfPose } from "../PureCalf.ts";
import { guides, identifyGuide, stackDiagrams } from "../guides.ts";
import { modelFor } from "../catalog.ts";

test("plate-loaded calf press stays independent of stack and Rotary Calf", () => {
  assert.equal(identifyGuide(guides.pureCalf[0]), "pureCalf");
  assert.equal(modelFor("pureCalf"), undefined);
  assert.ok(!stackDiagrams.includes("pureCalf"));
  assert.equal(identifyGuide("Plate-loaded leg press", false, "pureCalf"), "rotaryPress");
  for (const label of ["Rotary Calf", "M915", "Seated calf raise", "Pure Strength Seated Calf"])
    assert.equal(identifyGuide(label, false, "pureCalf"), undefined);
});

test("calf press maintains leg lengths and rail contact throughout travel", () => {
  const start = calfPose(0);
  assert.ok(calfPose(0.5).travel > 0.06);
  for (let i = 0; i <= 40; i++) {
    const { hip, knee, ankle, angle } = calfPose(i / 40);
    assert.ok(Math.abs(hip.distanceTo(knee) - start.hip.distanceTo(start.knee)) < 1e-8);
    assert.ok(Math.abs(knee.distanceTo(ankle) - start.knee.distanceTo(start.ankle)) < 1e-8);
    assert.ok(Math.abs(ankle.y + 0.15 * Math.sin(angle) - 0.075 * Math.cos(angle) - 0.24) < 1e-8);
    assert.ok(Math.abs(ankle.z + 0.15 * Math.cos(angle) + 0.075 * Math.sin(angle) - 0.59) < 1e-8);
  }
});
