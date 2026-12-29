import test from "node:test";
import assert from "node:assert/strict";
import { Vector3, Quaternion } from "three";
import { models } from "../catalog.ts";
import { guides } from "../guides.ts";
import { createExerciseScene, exerciseCamera } from "../ExerciseScene.ts";

function sample(id, check) {
  let scene;
  const demo = createExerciseScene(
    id,
    1.12,
    {
      render(s) {
        scene = s;
        s.updateMatrixWorld(true);
      },
      dispose() {},
    },
    () => {},
  );
  try {
    for (let i = 0; i <= 80; i++) {
      const t = i / 80;
      const view = exerciseCamera(id, t);
      demo.draw(t, view.angle, view.elevation, true);
      const athlete = scene.children.find((x) => x.isSkinnedMesh);
      assert.ok(
        scene.background?.isDataTexture && athlete?.material.map?.isDataTexture,
        id,
      );
      check(
        athlete.skeleton.bones.map((b) => b.matrixWorld),
        scene,
        i,
      );
    }
  } finally {
    demo.dispose();
  }
}

test("all machine and saved guide animations have a textured, continuous full-body rig", () => {
  for (const id of [...models, ...Object.keys(guides)]) {
    let previous, start;
    sample(id, (bones, scene, i) => {
      assert.equal(bones.length, 15, id);
      const rotations = bones.map((m, b) => {
        const label = id + " bone " + b + " sample " + i;
        assert.ok(
          m.elements.every(Number.isFinite) && m.determinant() > 0.5,
          label,
        );
        const q = new Quaternion();
        m.decompose(new Vector3(), q, new Vector3());
        q.normalize();
        if (previous) assert.ok(q.angleTo(previous[b]) < 0.52, label);
        return q;
      });
      if (!i) start = bones.map((m) => m.clone());
      if (i === 80) assert.deepEqual(bones, start, id);
      previous = rotations;
    });
  }
});
test("footplate contact and knee pivots hold through both halves of each rep", () => {
  for (const id of ["M951", "M990", "M991"]) {
    let first;
    sample(id, (bones, scene, i) => {
      for (const s of [-1, 1]) {
        const index = s === 1 ? 8 : 11;
        const knee = new Vector3(s * 0.153, 0.145, 0.065).applyMatrix4(
          bones[index],
        );
        const ankle = new Vector3(s * 0.2, -0.296, 0.053).applyMatrix4(
          bones[index + 2],
        );
        const x = 0.24 + s * 0.113;
        if (id === "M951") {
          assert.ok(ankle.distanceTo(new Vector3(x, 0.65, 0.601)) < 1e-5);
          if (!i) first = knee.y;
          if (i === 40) assert.ok(first - knee.y > 0.2);
        } else {
          const lever = scene.getObjectByName("Knee lever");
          assert.ok(knee.distanceTo(new Vector3(x, 0.61, 0.47)) < 1e-5);
          assert.ok(
            lever
              .worldToLocal(ankle)
              .distanceTo(new Vector3(x, -0.436, 0.006)) < 1e-5,
          );
        }
      }
    });
  }
});
