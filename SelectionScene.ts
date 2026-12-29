import { movingAthlete } from "./PressAthlete.ts";
import { gymStudio, finishFrame, fitCamera, batch } from "./PressStudio.ts";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
type Point = [number, number, number];
export function selectionScene(scene: T.Scene, curl: boolean, press = false) {
  const room = gymStudio(scene, false);
  const athlete = movingAthlete(scene);
  const root = new T.Group();
  scene.add(root);
  const C = 0xa9b8c5,
    pad = 0x67252d,
    B = 0x20232b,
    D = 0x353942,
    Y = 0xffc209,
    S = 0x697583;
  const V = (...a: Point) => new T.Vector3(...a),
    mats: Record<number, T.MeshStandardMaterial> = {};
  function add(g: T.BufferGeometry, c: number, pos: Point, group = root) {
    let m = new T.Mesh(
      g,
      (mats[c] ??= new T.MeshStandardMaterial({
        color: c,
        roughness: c === C ? 0.32 : c === pad ? 0.78 : 0.56,
        metalness: c === C ? 0.56 : 0.04,
      })),
    );
    if (c === C || c === S) finishFrame(m.material);
    m.castShadow = m.receiveShadow = true;
    m.position.set(...pos);
    group.add(m);
    return m;
  }
  function box(
    p: Point,
    w: number,
    h: number,
    d: number,
    r: number,
    c: number,
    g = root,
  ) {
    return add(new RoundedBoxGeometry(w, h, d, 3, r), c, p, g);
  }
  function pipe(a: Point, b: Point, r: number, c: number, g = root) {
    let x = V(...a),
      y = V(...b),
      v = y.clone().sub(x),
      m = add(
        new T.CylinderGeometry(r, r, v.length(), 32),
        c,
        x.lerp(y, 0.5).toArray(),
        g,
      );
    m.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize());
    return m;
  }
  function tube(points: Point[], r: number, c: number) {
    add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => V(...p))),
        42,
        r,
        16,
        false,
      ),
      c,
      [0, 0, 0],
    );
  }

  tube(
    [
      [-0.82, 0.05, 0.06],
      [-0.82, 1.19, 0.06],
      [-0.79, 1.38, 0.06],
      [-0.68, 1.45, 0.06],
      [-0.34, 1.45, 0.06],
      [-0.22, 1.38, 0.06],
      [-0.19, 1.19, 0.06],
      [-0.19, 0.05, 0.06],
    ],
    0.044,
    C,
  );
  box([-0.505, 0.74, -0.023], 0.55, 1.34, 0.075, 0.035, D);
  box([-0.505, 1.405, 0.08], 0.34, 0.18, 0.126, 0.041, B);
  box([-0.505, 1.446, 0.146], 0.171, 0.034, 0.01, 0.004, Y);
  for (let x of [-0.57, -0.44]) {
    box([x, 1.381, 0.145], 0.091, 0.011, 0.006, 0.003, S);
    box([x, 1.35, 0.145], 0.058, 0.01, 0.006, 0.003, S);
  }
  for (let x of [-0.82, -0.19]) {
    box([x, 0.049, 0.07], 0.115, 0.098, 0.26, 0.04, B);
  }
  for (let x of [-0.639, -0.371])
    pipe([x, 0.09, 0.11], [x, 1.32, 0.11], 0.012, C);
  pipe([-0.505, 0.2, 0.11], [-0.505, 1.38, 0.11], 0.007, B);
  const moving = new T.Group();
  root.add(moving);
  for (let i = 0; i < 16; i++) {
    const g = i >= 10 ? moving : root;
    box(
      [-0.505, 0.119 + i * 0.032, 0.11],
      0.465,
      0.029,
      0.208,
      0.006,
      i % 2 ? B : D,
      g,
    );
    box([-0.505, 0.119 + i * 0.032, 0.216], 0.047, 0.018, 0.006, 0.002, S, g);
    pipe(
      [-0.505, 0.119 + i * 0.032, 0.22],
      [-0.505, 0.119 + i * 0.032, 0.223],
      0.005,
      B,
      g,
    );
  }
  pipe([-0.505, 0.439, 0.22], [-0.505, 0.439, 0.272], 0.021, Y, moving);
  box([-0.505, 0.632, 0.11], 0.4, 0.033, 0.165, 0.012, B, moving);
  pipe([-0.64, 0.65, 0.11], [-0.64, 0.661, 0.11], 0.04, Y, moving);
  const carriage = new T.Group();
  root.add(carriage);
  if (press) {
    // Fixed footplate and twin rails. The seat and upper body travel together.
    for (const x of [0.05, 0.43]) {
      box([x, 0.07, 0.07], 0.085, 0.11, 1.58, 0.03, C);
      pipe([x, 0.13, 0.78], [x, 0.88, 0.78], 0.04, S);
      box([x, 0.16, 0], 0.125, 0.075, 0.36, 0.025, B, carriage);
    }
    box([0.24, 0.72, 0.74], 0.65, 0.53, 0.075, 0.035, D);
    for (let i = 0; i < 11; i++)
      box([0.24, 0.49 + i * 0.045, 0.698], 0.6, 0.013, 0.012, 0.005, S);
    box([0.24, 0.285, 0.01], 0.23, 0.23, 0.22, 0.025, S, carriage);
    box([-0.08, 0.075, 0.07], 0.32, 0.08, 0.08, 0.03, C);
  } else {
    tube(
      [
        [-0.19, 0.095, 0.07],
        [-0.08, 0.104, 0.09],
        [0.32, 0.104, 0.1],
        [0.48, 0.13, 0.09],
        [0.51, 0.22, 0.07],
        [0.51, 0.436, 0.04],
      ],
      0.047,
      C,
    );
    tube(
      [
        [-0.2, 0.09, 0.07],
        [0.08, 0.086, -0.194],
        [0.39, 0.082, -0.3],
        [0.49, 0.082, -0.31],
      ],
      0.043,
      C,
    );
    box([0.49, 0.056, -0.31], 0.13, 0.11, 0.14, 0.035, B);
    pipe([0.26, 0.105, 0.094], [0.26, 0.44, 0.094], 0.053, S);
  }
  const seatStart = root.children.length;
  box([0.24, 0.434, 0.019], 0.53, 0.086, 0.51, 0.035, B);
  box([0.24, 0.495, 0.026], 0.484, 0.117, 0.503, 0.055, pad).rotation.x = 0.057;
  box([0.24, 0.478, 0.303], 0.5, 0.118, 0.185, 0.054, pad).rotation.x = 0.13;
  pipe([0.24, 0.41, -0.205], [0.24, 1.223, -0.416], 0.034, S);
  box([0.24, 0.824, -0.268], 0.4, 0.548, 0.123, 0.059, pad).rotation.x = -0.24;
  box([0.24, 1.218, -0.373], 0.324, 0.227, 0.122, 0.057, pad).rotation.x =
    -0.24;
  for (let x of [-0.035, 0.518]) {
    pipe([x, 0.407, -0.105], [x, 0.514, 0.116], 0.023, C);
    pipe([x, 0.514, 0.1], [x, 0.514, 0.296], 0.025, B);
    pipe([x, 0.514, 0.107], [x, 0.514, 0.119], 0.026, Y);
    pipe([x, 0.514, 0.275], [x, 0.514, 0.287], 0.026, Y);
    pipe([x, 0.514, 0.295], [x, 0.514, 0.305], 0.025, S);
    pipe([x, 0.478, 0.19], [x, 0.442, 0.26], 0.015, Y);
  }
  for (const item of root.children.slice(seatStart)) carriage.add(item);
  if (!press) {
    tube(
      [
        [-0.19, 0.109, 0.066],
        [-0.133, 0.239, 0.2],
        [-0.105, 0.517, 0.402],
        [-0.1, 0.614, 0.467],
      ],
      0.043,
      C,
    );
    pipe([-0.164, 0.61, 0.47], [-0.116, 0.61, 0.47], 0.195, D);
    pipe([-0.12, 0.61, 0.47], [-0.02, 0.61, 0.47], 0.098, B);
    pipe([-0.015, 0.61, 0.47], [0.005, 0.61, 0.47], 0.075, S);
    pipe([-0.14, 0.75, 0.42], [-0.14, 1.04, 0.367], 0.016, C);
    pipe([-0.14, 1.04, 0.367], [-0.14, 1.079, 0.36], 0.021, Y);
  }
  const lever = new T.Group();
  lever.position.set(0, 0.61, 0.47);
  lever.name = "Knee lever";
  function roller(y: number, z: number, g: T.Group) {
    pipe([-0.072, y, z], [0.535, y, z], 0.025, C, g);
    pipe([0.014, y, z], [0.48, y, z], 0.082, pad, g);
    pipe([0.48, y, z], [0.49, y, z], 0.07, D, g);
    pipe([0.49, y, z], [0.5, y, z], 0.045, S, g);
    pipe([0.5, y, z], [0.506, y, z], 0.024, Y, g);
  }
  if (!press) {
    root.add(lever);
    pipe([-0.065, 0, 0], [-0.065, -0.36, curl ? -0.09 : 0.1], 0.035, C, lever);
    roller(-0.36, curl ? -0.09 : 0.1, lever);
    if (curl) {
      pipe([-0.065, -0.36, -0.09], [-0.065, -0.3, 0.114], 0.031, C, lever);
      roller(-0.3, 0.114, lever);
      pipe([-0.045, 0.61, 0.47], [-0.045, 0.743, 0.31], 0.026, C);
      pipe([-0.045, 0.743, 0.31], [0.468, 0.743, 0.31], 0.076, pad);
    }
    batch(lever);
  }
  for (const assembly of [root, carriage, moving]) batch(assembly);
  const frame = fitCamera([
    new T.Box3(V(-0.87, 0, -0.16), V(-0.14, 1.51, 0.27)),
    new T.Box3(V(-0.1, 0, -0.48), V(0.59, 1.48, 0.46)),
    new T.Box3(V(-0.08, 0.03, 0.45), V(0.57, 0.98, press ? 0.84 : 1.04)),
    ...(press ? [new T.Box3(V(0.01, 0, -0.78), V(0.47, 1.51, -0.42))] : []),
  ]);
  return (
    t: number,
    angle: number,
    elevation: number,
    figure: boolean,
    aspect: number,
  ) => {
    const p = (1 - Math.cos(t * 2 * Math.PI)) * 0.5;

    const turn = (lever.rotation.x = curl
      ? -1.49 + p * 1.52
      : -0.06 - p * 1.42);
    const z = (carriage.position.z = press ? 0.042 - 0.321 * p : 0);
    moving.position.y = 0.24 * p;
    athlete.mesh.visible = figure;
    const hip = V(0.24, 0.656, z - 0.034),
      chest = V(0.24, 1.11, z - 0.151);
    athlete.torso(hip, chest, V(0, 0, 1), p, 0.115);
    for (const s of [-1, 1]) {
      const x = 0.24 + s * 0.113;
      const h = V(x, hip.y, hip.z);
      let knee = V(x, 0.61, 0.47);
      const axis = V(1, 0, 0);
      let ankle = V(0, -0.436, 0.006).applyAxisAngle(axis, turn).add(knee);
      let toe = V(0, 0, 1).applyAxisAngle(axis, turn);
      if (press) {
        ankle = V(x, 0.65, 0.601);
        const reach = ankle.clone().sub(h);
        const bend = Math.sqrt(
          Math.max(0, 0.465 ** 2 - reach.lengthSq() * 0.25),
        );
        knee = h
          .clone()
          .lerp(ankle, 0.5)
          .addScaledVector(V(0, reach.z, -reach.y).normalize(), bend);
        toe = V(0, 1, 0);
      }
      athlete.leg(s, h, knee, ankle, toe);
      athlete.arm(
        s,
        V(0.24 + s * 0.19, chest.y, chest.z),
        V(0.24 + s * 0.267, 0.848, z + 0.026),
        V(s < 0 ? -0.035 : 0.518, 0.524, z + 0.186),
        V(0, 0, 1),
        V(s * 0.3, 0, -1),
      );
    }
    room(angle, elevation, aspect, false, figure);
    return frame(angle, elevation, aspect);
  };
}
