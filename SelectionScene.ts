import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
type Point = [number, number, number];
export function selectionScene(scene: T.Scene, curl: boolean, press = false) {
  scene.background = new T.Color(0x141519);
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  scene.add(new T.HemisphereLight(0xffffff, 0x939bb0, 2.1));
  for (const [x, y, z, p] of [
    [4, 7, 3, 2.35],
    [-3, 3, -4, 3.8],
    [-4, 2, 2, 1.1],
  ]) {
    let l = new T.DirectionalLight(0xffffff, p);
    l.position.set(x, y, z);
    scene.add(l);
  }
  const root = new T.Group();
  scene.add(root);
  const C = 0xa9b8c5,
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
        roughness: c === C ? 0.32 : 0.56,
        metalness: c === C ? 0.36 : 0.09,
      })),
    );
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
  box([0.24, 0.495, 0.026], 0.484, 0.117, 0.503, 0.055, D).rotation.x = 0.057;
  box([0.24, 0.478, 0.303], 0.5, 0.118, 0.185, 0.054, B).rotation.x = 0.13;
  pipe([0.24, 0.41, -0.205], [0.24, 1.223, -0.416], 0.034, S);
  box([0.24, 0.824, -0.268], 0.4, 0.548, 0.123, 0.059, B).rotation.x = -0.24;
  box([0.24, 1.218, -0.373], 0.324, 0.227, 0.122, 0.057, B).rotation.x = -0.24;
  for (let x of [-0.035, 0.518]) {
    pipe([x, 0.407, -0.105], [x, 0.514, 0.116], 0.023, C);
    pipe([x, 0.514, 0.1], [x, 0.514, 0.296], 0.025, B);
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
  if (!press) root.add(lever);
  const leg = new T.Group(),
    ham = new T.Group();
  lever.add(leg, ham);
  function roller(y: number, z: number, g: T.Group) {
    pipe([-0.072, y, z], [0.535, y, z], 0.025, C, g);
    pipe([0.014, y, z], [0.48, y, z], 0.082, B, g);
    pipe([0.48, y, z], [0.49, y, z], 0.07, D, g);
    pipe([0.49, y, z], [0.5, y, z], 0.045, S, g);
    pipe([0.5, y, z], [0.506, y, z], 0.024, Y, g);
  }
  pipe([-0.065, 0, 0], [-0.065, -0.36, 0.1], 0.035, C, leg);
  roller(-0.36, 0.1, leg);
  pipe([-0.065, 0, 0], [-0.065, -0.36, -0.09], 0.035, C, ham);
  pipe([-0.065, -0.36, -0.09], [-0.065, -0.3, 0.114], 0.031, C, ham);
  roller(-0.36, -0.09, ham);
  roller(-0.3, 0.114, ham);
  const thigh = new T.Group();
  root.add(thigh);
  pipe([-0.045, 0.61, 0.47], [-0.045, 0.743, 0.31], 0.026, C, thigh);
  pipe([-0.045, 0.743, 0.31], [0.468, 0.743, 0.31], 0.076, B, thigh);

  // All coordinates in the same machine space. The shins share the lever pivot.
  const athlete = new T.Group(),
    shins = new T.Group();
  carriage.add(athlete);
  lever.add(shins);
  const white = 0xeef2f6,
    gold = 0xffc42c;
  function joint(p: Point, r: number, c = white, g = athlete) {
    return add(new T.SphereGeometry(r, 28, 18), c, p, g);
  }
  function bone(a: Point, b: Point, r: number, g = athlete, c = white) {
    pipe(a, b, r, c, g);
    joint(a, r, c, g);
    joint(b, r, c, g);
  }
  const pelvis: Point = [0.24, 0.648, -0.034],
    shoulders: Point = [0.24, 1.076, -0.151];
  bone(pelvis, shoulders, 0.043);
  bone(shoulders, [0.24, 1.21, -0.162], 0.031);
  joint([0.24, 1.301, -0.155], 0.104).scale.set(0.92, 1.1, 1);
  bone([0.24, 1.286, -0.077], [0.24, 1.278, -0.041], 0.019);
  bone([0.085, 1.076, -0.151], [0.395, 1.076, -0.151], 0.036);
  bone([0.134, 0.648, -0.034], [0.346, 0.648, -0.034], 0.042);
  const pressLegs = new T.Group();
  root.add(pressLegs);
  const moveLegs: Array<(z: number) => void> = [];
  for (const side of [-1, 1]) {
    const x = 0.24 + side * 0.106;
    const shoulder: Point = [0.24 + side * 0.155, 1.076, -0.151],
      elbow: Point = [0.24 + side * 0.234, 0.788, -0.065],
      hand: Point = [side < 0 ? -0.035 : 0.518, 0.543, 0.194];
    bone(shoulder, elbow, 0.029);
    bone(elbow, hand, 0.025);
    joint(hand, 0.039);
    joint(elbow, 0.034);
    if (press) {
      const ankle = V(x, 0.65, 0.59),
        knee = joint([x, 0, 0], 0.052, gold, pressLegs);
      const upper = pipe([0, 0, 0], [0, 0.46, 0], 0.042, white, pressLegs);
      const lower = pipe([0, 0, 0], [0, 0.46, 0], 0.028, white, pressLegs);
      bone([x, 0.65, 0.59], [x, 0.65, 0.66], 0.028, pressLegs);
      bone([x, 0.59, 0.66], [x, 0.806, 0.66], 0.035, pressLegs);
      const up = V(0, 1, 0);
      moveLegs.push((z) => {
        const hip = V(x, 0.648, z - 0.034),
          axis = ankle.clone().sub(hip);
        // Equal-length thigh and shin: knee is on the perpendicular bisector.
        const bend = Math.sqrt(Math.max(0, 0.46 ** 2 - axis.lengthSq() / 4));
        knee.position
          .copy(hip)
          .lerp(ankle, 0.5)
          .addScaledVector(V(0, axis.z, -axis.y).normalize(), bend);
        for (const [mesh, point] of [
          [upper, hip],
          [lower, ankle],
        ] as const) {
          mesh.position.copy(point).lerp(knee.position, 0.5);
          mesh.quaternion.setFromUnitVectors(
            up,
            knee.position.clone().sub(point).normalize(),
          );
        }
      });
      continue;
    }
    bone([x, 0.648, -0.034], [x, 0.61, 0.47], 0.042);
    joint([x, 0.61, 0.47], 0.051, gold);
    bone([x, 0, 0], [x, -0.436, 0.012], 0.023, shins);
    joint([x, -0.435, 0.012], 0.028, white, shins);
    bone([x, -0.462, -0.023], [x, -0.476, 0.13], 0.034, shins);
  }

  return (
    t: number,
    angle: number,
    elevation: number,
    figure: boolean,
    aspect: number,
  ) => {
    athlete.visible = shins.visible = figure;

    const p = (1 - Math.cos(t * 2 * Math.PI)) * 0.5;
    leg.visible = !curl;
    ham.visible = thigh.visible = curl;
    lever.rotation.x = curl ? -1.49 + p * 1.52 : -0.06 - p * 1.42;
    pressLegs.visible = figure;
    if (press) {
      carriage.position.z = 0.042 - 0.321 * p;
      moveLegs.forEach((move) => move(carriage.position.z));
    }
    moving.position.y = 0.24 * p;
    const w = aspect,
      h = 1;
    const ext = Math.max(0.98, (1.05 * h) / w);
    cam.left = (-ext * w) / h;
    cam.right = -cam.left;
    cam.top = ext;
    cam.bottom = -ext;
    cam.updateProjectionMatrix();
    const center = V(-0.105, 0.737, 0.15);
    cam.position
      .set(Math.sin(angle) * 4, 4 * Math.tan(elevation), Math.cos(angle) * 4)
      .add(center);
    cam.lookAt(center);

    return cam;
  };
}
