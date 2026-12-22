import { test } from "node:test";
import assert from "node:assert/strict";
import { Scene, Vector3 } from "three";
import { selectionScene } from "../SelectionScene.ts";

for (const curl of [true, false]) {
  test(
    (curl ? "M990" : "M991") +
      " moves the lower legs with the lever and hides the entire figure",
    () => {
      const scene = new Scene();
      const pose = selectionScene(scene, curl);
      const sample = (t, show) => {
        const camera = pose(t, 1.02, 0.135, show, 1.1);
        camera.updateMatrixWorld();
        scene.updateMatrixWorld();
        const joints = [];
        scene.traverseVisible((mesh) => {
          if (!mesh.isMesh || mesh.material.color.getHex() !== 0xeef2f6) return;
          const center = mesh.getWorldPosition(new Vector3());
          const point = center.clone().project(camera);
          assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1);
          joints.push(center);
        });
        return joints;
      };
      const initial = sample(0, true);
      const end = sample(0.5, true);
      assert.ok(initial.length > 10);
      const moving = initial.filter((p, i) => p.distanceTo(end[i]) > 0.15);
      assert.ok(moving.length > 0);
      assert.ok(initial.some((p, i) => p.y > 1 && p.equals(end[i])));
      const low = (positions) => Math.min(...positions.map((p) => p.y));
      assert.ok(curl ? low(initial) > low(end) : low(initial) < low(end));
      assert.deepEqual(sample(0.5, false), []);
      assert.deepEqual(sample(1, true), initial);
    },
  );
}
