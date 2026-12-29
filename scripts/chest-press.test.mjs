import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { createExerciseScene, defaultAngle } from "../ExerciseScene.ts";
import { pressCamera } from "../ChestPress.ts";

test("the moving camera loops and the scene releases its offline textures", () => {
  const disposed = [];
  let room;
  const demo = createExerciseScene(
    "M970",
    1.2,
    {
      render(scene) {
        if (room) return;
        room = scene.background;
        const body = scene.children.find((obj) => obj.isSkinnedMesh);
        for (const map of [room, body.material.map]) {
          assert.ok(map.isDataTexture);
          assert.equal(
            map.image.data.length,
            map.image.width * map.image.height * 4,
          );
          map.addEventListener("dispose", () => disposed.push(map));
        }
      },
      dispose() {},
    },
    () => {},
  );
  for (const detail of [true, false]) {
    const start = pressCamera(0, detail);
    const end = pressCamera(1, detail);
    assert.deepEqual(start, pressCamera(2, detail));
    assert.notEqual(start.angle, end.angle);
    demo.draw(0, start.angle, start.elevation, true, "vertical", detail);
    const offset = room.offset.clone();
    demo.draw(1, end.angle, end.elevation, true, "vertical", detail);
    assert.notDeepEqual(offset, room.offset);
  }
  demo.dispose();
  assert.equal(new Set(disposed).size, 2);
});

for (const id of ["M970", "chest"]) {
  test(
    id + " keeps both hands attached to the selected pair throughout a rep",
    () => {
      let model;
      const demo = createExerciseScene(
        id,
        1.1,
        {
          render(scene) {
            model = scene;
            scene.updateMatrixWorld(true);
          },
          dispose() {},
        },
        () => {},
      );
      function sample(t, grip) {
        demo.draw(t, defaultAngle(id), 0.135, true, grip);
        const body = model.children.find((obj) => obj.isSkinnedMesh);
        const sleeves = [];
        model.traverseVisible((mesh) => {
          if (mesh.material?.color?.getHex() === 0xffb400)
            sleeves.push(mesh.getWorldPosition(new Vector3()));
        });
        assert.equal(sleeves.length, 2);
        for (const [i, side] of [
          [3, 1],
          [6, -1],
        ]) {
          const center = sleeves.find((p) => Math.sign(p.x) === side);
          const wrist = new Vector3(side * 0.492, 0.716, 0.182).applyMatrix4(
            body.skeleton.bones[i].matrixWorld,
          );
          assert.ok(Math.abs(center.distanceTo(wrist) - 0.091) < 0.002);
        }
        return sleeves.find((p) => p.x > 0);
      }
      const upper = sample(0, "horizontal");
      const lower = sample(0, "vertical");
      assert.ok(upper.y > lower.y && upper.x > lower.x);
      for (const grip of ["horizontal", "vertical"]) {
        const start = sample(0, grip);
        const extension = sample(0.42, grip);
        assert.ok(extension.z > start.z + 0.28 && extension.x < start.x);
        for (let frame = 1; frame < 25; frame++) sample(frame / 25, grip);
        assert.deepEqual(sample(1, grip), start);
      }
      demo.dispose();
    },
  );
}
