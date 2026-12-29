import fs from "node:fs";
import path from "node:path";
import { Vector3, MathUtils } from "three";
import {
  createExerciseScene,
  exerciseCamera,
  resolveMotion,
} from "../../ExerciseScene.ts";
import { models } from "../../catalog.ts";
import { guides } from "../../guides.ts";

const output = process.argv[2];
const roster = new Set([
  ...models,
  ...Object.keys(guides).map((id) => resolveMotion(id) ?? id),
]);
for (const id of process.argv.length > 3 ? process.argv.slice(3) : roster) {
  if (!roster.has(id)) throw new Error(id);
  const dir = path.join(output, id);
  fs.mkdirSync(dir, { recursive: true });
  const save = (name, a) =>
    fs.writeFileSync(
      path.join(dir, name),
      Buffer.from(a.buffer, a.byteOffset, a.byteLength),
    );
  let scene, camera;
  const demo = createExerciseScene(
    id,
    16 / 9,
    {
      render(s, c) {
        scene = s;
        camera = c;
        scene.updateMatrixWorld(true);
      },
      dispose() {},
    },
    () => {},
  );
  demo.draw(0, 0, 0.14, true, "horizontal");
  const meshes = [];
  scene.traverseVisible((o) => {
    if (o.isMesh && o.geometry.type !== "PlaneGeometry") meshes.push(o);
  });
  const desc = meshes.map((o, i) => {
    const g = o.geometry,
      a = g.attributes;
    save(i + ".v", a.position.array);
    save(i + ".n", a.normal.array);
    if (g.index) save(i + ".i", Uint32Array.from(g.index.array));
    if (o.isSkinnedMesh) {
      save("finish", a.finish.array);
      save("rgb", a.color.array);
      save("uv", a.uv.array);
    }
    return {
      id: i,
      color: o.material.color.getHexString(),
      metal: o.material.metalness,
      rough: o.material.roughness,
      body: !!o.isSkinnedMesh,
      index: !!g.index,
    };
  });
  const body = meshes.find((o) => o.isSkinnedMesh);
  const a = body.geometry.attributes,
    q = new Vector3(),
    verts = new Float32Array(a.position.count * 3);
  const frames = [],
    count = id === "walk" ? 30 : 96;
  for (let i = 0; i < (id === "M970" ? 192 : count); i++) {
    const t = (i % count) / count;
    const { angle, elevation } = exerciseCamera(id, t);
    demo.draw(t, angle, elevation, true, i < 96 ? "horizontal" : "vertical");
    const phase =
      id === "M970" ? (t < 0.42 ? t / 0.42 : (1 - t) / 0.58) : 2 * t;
    const p = 0.5 - 0.5 * Math.cos(Math.PI * phase);
    for (let j = 0; j < a.position.count; j++) {
      q.fromBufferAttribute(a.position, j);
      if (a.finish.getX(j) === 1) {
        const sw = MathUtils.smoothstep;
        const c =
          (1 - p) *
          sw(q.y, 0.7, 0.96) *
          (1 - sw(q.y, 0.97, 1.12)) *
          sw(q.z, 0, 0.11);
        q.x += q.x * 0.021 * c;
        q.z += 0.009 * c;
      }
      body.applyBoneTransform(j, q).toArray(verts, j * 3);
    }
    save("body-" + i, verts);
    frames.push({
      p,
      angle,
      eye: camera.position.toArray(),
      forward: camera.getWorldDirection(new Vector3()).toArray(),
      fov: camera.fov,
      world: meshes.map((o) => o.matrixWorld.toArray()),
      mats: meshes.map((o) => o.material.color.getHexString()),
    });
  }
  fs.writeFileSync(
    path.join(dir, "all.json"),
    JSON.stringify({ frames, desc }),
  );
  console.log(id, desc.length, frames.length);
  demo.dispose();
}
