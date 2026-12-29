import { test } from "node:test";
import assert from "node:assert/strict";
import { Scene, Vector3 } from "three";
import { machineScene } from "../MachineScene.ts";
import { modelFor } from "../catalog.ts";
import { upperBackLever } from "../UpperBack.ts";

test("Upper Back guide and workout use the same horizontal rowing handles", () => {
  assert.equal(modelFor("upperBack"), "M946");
  const scene = new Scene();
  const pose = machineScene(scene, "M946");
  const handles = scene.children.filter(
    (m) =>
      m.isMesh &&
      m.geometry.type === "CylinderGeometry" &&
      Math.abs(m.scale.y - 0.204) < 1e-8 &&
      m.scale.x === 0.019,
  );
  assert.equal(handles.length, 2);
  const count = scene.children.length;
  for (let frame = 0; frame <= 64; frame++) {
    const t = frame / 64;
    const p = (1 - Math.cos(t * 2 * Math.PI)) / 2;
    const camera = pose(t, 0.79, 0.135, true, 1.37);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    assert.equal(scene.children.length, count);
    for (const [i, s] of [-1, 1].entries()) {
      const { hand, pivot } = upperBackLever(s, p);
      const grip = handles[i];
      assert.ok(grip.position.distanceTo(hand) < 1e-8);
      assert.ok(
        Math.abs(new Vector3(0, 1, 0).applyQuaternion(grip.quaternion).x) >
          0.999,
      );
      assert.ok(
        Math.abs(Math.hypot(hand.x - pivot.x, hand.z - pivot.z) - 0.39) < 1e-8,
      );
      assert.ok(hand.distanceTo(new Vector3(s * 0.201, 1.07, 0)) < 0.65);
      assert.ok(Math.abs(hand.x) + 0.105 < 0.764);
      assert.ok(Math.abs(hand.clone().project(camera).x) < 1);
      if (frame === 0 || frame === 64) assert.ok(hand.z > 0.61);
      if (frame === 32) assert.ok(hand.z < 0.18);
    }
  }
});
