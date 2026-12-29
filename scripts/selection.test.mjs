import { test } from "node:test";
import assert from "node:assert/strict";
import { Scene, Vector3 } from "three";
import { selectionScene } from "../SelectionScene.ts";

// Probe the actual skinned vertices. The old figure's sphere centers no longer
// represent the soles, knees or head, and a bone can move without its mesh.
function visibleBody(scene, camera) {
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld();
  const points = [];
  scene.traverseVisible((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const { position, finish } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const rest = new Vector3().fromBufferAttribute(position, i);
      const material = finish.getX(i);
      if (material !== 3 && i % 18 !== 0) continue;
      const point = mesh
        .getVertexPosition(i, new Vector3())
        .applyMatrix4(mesh.matrixWorld);
      const ndc = point.clone().project(camera);
      assert.ok(Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1);
      points.push({ rest, point, material });
    }
  });
  return points;
}

for (const curl of [true, false]) {
  test(
    (curl ? "M990" : "M991") +
      " moves the lower legs with the lever and hides the entire figure",
    () => {
      const scene = new Scene();
      const pose = selectionScene(scene, curl);
      const sample = (t, show) => {
        const camera = pose(t, 1.02, 0.135, show, 1.1);
        return visibleBody(scene, camera).map(({ point }) => point);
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
test("horizontal press moves the carriage, keeps both feet planted and flexes the knees", () => {
  const scene = new Scene();
  const pose = selectionScene(scene, false, true);
  const sample = (t) => {
    const cam = pose(t, 1.02, 0.135, true, 1.1);
    const vertices = visibleBody(scene, cam);
    const knees = [-1, 1].map((s) => {
      const pivot = new Vector3(0.153 * s, 0.145, 0.065);
      return vertices
        .filter((v) => v.material === 2)
        .reduce((a, b) =>
          a.rest.distanceToSquared(pivot) < b.rest.distanceToSquared(pivot)
            ? a
            : b,
        ).point;
    });
    return {
      feet: vertices
        .filter((v) => v.material === 3 && v.rest.y < -0.363)
        .map((v) => v.point),
      knees,
      head: vertices.find((v) => v.material === 4).point,
    };
  };
  const start = sample(0),
    finish = sample(0.5);
  assert.equal(start.knees.length, 2);
  assert.ok(start.feet.length >= 4);
  assert.deepEqual(start.feet, finish.feet);
  assert.ok(finish.head.z < start.head.z - 0.3);
  for (const i of [0, 1])
    assert.ok(finish.knees[i].y < start.knees[i].y - 0.15);
  assert.deepEqual(start, sample(1));
});
