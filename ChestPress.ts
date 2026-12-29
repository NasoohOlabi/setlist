import { gymStudio, finishFrame, batch } from "./PressStudio.ts";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { createAthlete } from "./PressAthlete.ts";

export type Grip = "horizontal" | "vertical";
// One smooth camera pass over two slow reps. A manual drag takes over at the current angle.
export function pressCamera(t: number, detail: boolean) {
  const sweep = 0.5 + 0.5 * Math.cos(Math.PI * t);
  return {
    angle: detail ? 0.055 + 0.113 * sweep : 0.08 + 0.47 * sweep,
    elevation: detail ? 0.14 + 0.038 * sweep : 0.071 + 0.035 * sweep,
  };
}
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const up = v(0, 1, 0);
const surface = (color: number, roughness = 0.55, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });

// Distances in metres. The M970 has opposite-side vertical pivots at staggered heights.
export function chestPress(scene: T.Scene) {
  const fixed = new T.Group(),
    stack = new T.Group();
  scene.add(fixed, stack);
  let group = fixed;
  const enamel = surface(0x969da4, 0.31, 0.59),
    chrome = surface(0xdfebf5, 0.17, 0.75),
    graphite = surface(0x363c47, 0.38, 0.28),
    rubber = surface(0x181b22, 0.75),
    panel = surface(0x5d636e, 0.41, 0.38),
    black = surface(0x090b0f),
    leather = surface(0x67252d, 0.72),
    seam = surface(0x591e26, 0.5),
    yellow = surface(0xffbd17, 0.39);
  for (const material of [enamel, chrome, panel, graphite])
    finishFrame(material);
  const gold = surface(0xffb400, 0.42);
  gold.emissive.set(0xff8700).multiplyScalar(0.39);
  function put(g: T.BufferGeometry, m: T.Material, p: T.Vector3) {
    const obj = new T.Mesh(g, m);
    obj.position.copy(p);
    group.add(obj);
    return obj;
  }
  function block(
    p: T.Vector3,
    w: number,
    h: number,
    d: number,
    r: number,
    m: T.Material,
  ) {
    return put(new RoundedBoxGeometry(w, h, d, 2, r), m, p);
  }
  function bar(
    a: T.Vector3,
    b: T.Vector3,
    r: number,
    m: T.Material,
    top = r,
    sides = 20,
  ) {
    const axis = b.clone().sub(a);
    const obj = put(
      new T.CylinderGeometry(top, r, axis.length(), sides),
      m,
      a.clone().lerp(b, 0.5),
    );
    obj.quaternion.setFromUnitVectors(up, axis.normalize());
    return obj;
  }
  function tube(points: T.Vector3[], r: number, m: T.Material, fillet = 0.065) {
    const path = new T.CurvePath<T.Vector3>();
    let prev = points[0];
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i],
        a = points[i - 1],
        b = points[i + 1];
      const radius = Math.min(
        fillet,
        p.distanceTo(a) * 0.48,
        p.distanceTo(b) * 0.48,
      );
      const start = p.clone().lerp(a, radius / p.distanceTo(a));
      const end = p.clone().lerp(b, radius / p.distanceTo(b));
      path.add(new T.LineCurve3(prev, start));
      path.add(new T.QuadraticBezierCurve3(start, p, end));
      prev = end;
    }
    path.add(new T.LineCurve3(prev, points.at(-1)!));
    put(
      new T.TubeGeometry(
        path,
        Math.max(32, Math.ceil(path.getLength() / 0.009)),
        r,
        16,
      ),
      m,
      v(),
    );
  }
  function bolt(x: number, y: number, z: number, r = 0.009) {
    bar(v(x, y, z), v(x, y, z + 0.004), r, chrome);
    bar(
      v(x, y, z + 0.004),
      v(x, y, z + 0.005),
      r * 0.48,
      graphite,
      r * 0.48,
      6,
    );
  }
  // Small lettering pressed into the tower and load selector. No DOM canvas on Expo.
  const glyphs: Record<string, string> = {
    "0": "75557",
    "1": "26227",
    "2": "71747",
    "3": "71717",
    "4": "55711",
    "5": "74717",
    "6": "74757",
    "7": "71111",
    "8": "75757",
    "9": "75717",
    C: "74447",
    E: "74747",
    H: "55755",
    S: "74717",
    T: "72222",
    P: "75744",
    R: "75765",
    M: "57755",
    " ": "00000",
  };
  function stamp(
    label: string,
    p: T.Vector3,
    size: number,
    finish: T.Material,
  ) {
    const points: number[] = [];
    for (let i = 0; i < label.length; i++) {
      const bits = glyphs[label[i]];
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 3; x++) {
          if (Number(bits[y]) & (4 >> x)) {
            const a = (2.5 - y) * size,
              b = (label.length * 2 - i * 4 - x - 0.5) * size;
            points.push(
              0,
              a,
              b,
              0,
              a - size,
              b,
              0,
              a,
              b - size,
              0,
              a - size,
              b,
              0,
              a - size,
              b - size,
              0,
              a,
              b - size,
            );
          }
        }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geo.setAttribute(
      "uv",
      new T.Float32BufferAttribute(
        new Float32Array((points.length / 3) * 2),
        2,
      ),
    );
    geo.computeVertexNormals();
    put(geo, finish, p);
  }
  // Offset, rounded weight tower and the selector slot.
  const tx = -0.712;
  const tower = (x: number, y: number, z = 0) => v(tx + x, y, z);
  tube(
    [
      tower(0, 0.045, -0.345),
      tower(0, 1.475, -0.29),
      tower(0, 1.475, 0.29),
      tower(0, 0.045, 0.345),
    ],
    0.053,
    enamel,
    0.144,
  );
  bar(tower(0, 0.065, -0.35), tower(0, 0.065, 0.35), 0.043, enamel);
  for (const z of [-0.345, 0.345]) {
    bar(tower(0, 0.006, z), tower(0, 0.043, z), 0.069, rubber, 0.063);
    bar(tower(0, 0.042, z), tower(0, 0.057, z), 0.059, graphite);
  }
  for (const s of [-1, 1]) {
    const z = s * 0.149;
    block(tower(0.007, 0.744, z), 0.246, 1.205, 0.23, 0.053, panel);
    block(tower(0.046, 0.738, z), 0.188, 1.19, 0.215, 0.041, graphite);
    block(tower(0.142, 0.747, s * 0.15), 0.012, 1.085, 0.185, 0.006, panel);
    for (const y of [0.23, 1.26])
      bar(
        tower(0.147, y, s * 0.207),
        tower(0.153, y, s * 0.207),
        0.011,
        rubber,
      );
    bar(tower(0, 0.12, s * 0.115), tower(0, 1.453, s * 0.115), 0.012, chrome);
  }
  block(tower(-0.03, 0.745), 0.15, 1.2, 0.46, 0.04, rubber);
  block(tower(0.014, 1.444), 0.24, 0.185, 0.351, 0.049, graphite);
  block(tower(0.139, 1.434), 0.016, 0.113, 0.248, 0.007, rubber);
  block(tower(0.143, 1.511), 0.012, 0.024, 0.094, 0.005, yellow);
  stamp("M970", tower(0.1495, 1.511), 0.003, black);
  stamp("CHEST PRESS", tower(0.148, 1.478), 0.0029, enamel);
  // Raised pictograms on the instruction plate.
  for (const z of [-0.057, 0.057]) {
    const x = tx + 0.15;
    bar(v(x, 1.456, z), v(x + 0.003, 1.456, z), 0.01, enamel);
    tube(
      [
        v(x, 1.446, z),
        v(x, 1.407, z - 0.005),
        v(x, 1.407, z + 0.02),
        v(x, 1.392, z + 0.023),
      ],
      0.004,
      enamel,
    );
    bar(v(x, 1.44, z), v(x, 1.437, z + (z > 0 ? 0.034 : 0.017)), 0.003, enamel);
  }
  for (let i = 0; i < 20; i++) {
    group = i < 13 ? fixed : stack;
    const y = 0.16 + i * 0.031;
    block(tower(0.075, y), 0.094, 0.029, 0.16, 0.006, rubber);
    bar(tower(0.121, y), tower(0.123, y), 0.006, black);
    stamp(String((20 - i) * 5), tower(0.1226, y, 0.021), 0.0014, enamel);
  }
  bar(tower(0.116, 0.563), tower(0.159, 0.563), 0.009, chrome);
  bar(tower(0.149, 0.563), tower(0.182, 0.563), 0.019, yellow, 0.016);
  block(tower(0.072, 0.796), 0.111, 0.048, 0.155, 0.01, graphite);
  group = fixed;
  bar(tower(0.078, 0.796), tower(0.078, 1.442), 0.004, black);
  bar(tower(0.025, 1.4, -0.17), v(0, 1.393, -0.282), 0.045, enamel);
  bar(tower(0, 0.067, -0.322), v(0, 0.067, -0.322), 0.042, enamel);
  bar(tower(0, 0.26, -0.322), v(0, 0.26, -0.322), 0.047, enamel);
  // Easy Start lever, with two rubber-covered rungs.
  tube(
    [
      v(-0.68, 0.083, 0.32),
      v(-0.46, 0.083, 0.82),
      v(-0.46, 0.324, 0.82),
      v(-0.16, 0.324, 0.82),
    ],
    0.026,
    enamel,
    0.08,
  );
  bar(v(-0.46, 0.091, 0.82), v(-0.159, 0.091, 0.82), 0.024, enamel);
  for (const y of [0.091, 0.324]) {
    bar(v(-0.324, y, 0.82), v(-0.147, y, 0.82), 0.03, rubber);
    bar(v(-0.15, y, 0.82), v(-0.144, y, 0.82), 0.026, graphite);
  }
  for (const z of [-0.322, 0.25]) {
    bar(v(0, 0.003, z), v(0, 0.031, z), 0.068, rubber, 0.062);
    bar(v(0, 0.027, z), v(0, 0.05, z), 0.058, graphite);
  }
  bar(v(0, 0.07, -0.322), v(0, 0.07, 0.25), 0.044, enamel);
  bar(v(0, 0.036, -0.322), v(0, 1.402, -0.283), 0.056, enamel);
  bar(v(0, 0.033, 0.25), v(0, 0.349, 0.16), 0.055, enamel);
  bar(v(0, 0.265, 0.182), v(0, 0.426, 0.137), 0.043, chrome);
  block(v(0, 0.198, 0.257), 0.043, 0.25, 0.008, 0.003, rubber).rotation.x =
    -0.276;
  for (let i = 0; i < 10; i++)
    block(
      v(0, 0.101 + i * 0.021, 0.29 - i * 0.006),
      0.022,
      0.004,
      0.004,
      0.001,
      enamel,
    );
  bar(v(0, 0.365, 0.155), v(0, 0.365, 0.315), 0.009, chrome);
  block(v(0, 0.362, 0.312), 0.11, 0.018, 0.04, 0.009, yellow);
  // Padded shells with a darker welt running between the layers.
  for (const [y, z, w, h] of [
    [0.681, -0.077, 0.329, 0.332],
    [0.97, -0.137, 0.256, 0.23],
    [1.217, -0.18, 0.235, 0.249],
  ]) {
    bar(v(0, y, -0.31), v(0, y, z), 0.047, graphite);
    for (const [dz, scale, m] of [
      [-0.028, 0.99, rubber],
      [0, 1, seam],
      [0.014, 0.99, leather],
    ] as const)
      block(v(0, y, z + dz), w * scale, h * scale, 0.066, 0.032, m).rotation.x =
        -0.158;
  }
  block(v(0, 0.397, 0.121), 0.342, 0.044, 0.342, 0.022, rubber);
  block(v(0, 0.425, 0.121), 0.37, 0.047, 0.357, 0.023, seam);
  block(v(0, 0.452, 0.121), 0.369, 0.094, 0.357, 0.042, leather);
  // Yoke, bearing collars and belt drive.
  tube(
    [
      v(-0.33, 1.408, 0.115),
      v(-0.33, 1.408, -0.283),
      v(0.33, 1.408, -0.283),
      v(0.33, 1.408, 0.115),
    ],
    0.044,
    enamel,
    0.095,
  );
  const arms = [-1, 1].map((s) => {
    group = fixed;
    const height = 1.565 + s * 0.036;
    const pivot = v(-s * 0.33, 0, 0.115);
    const hinge = (y: number) => v(pivot.x, y, pivot.z);
    bar(hinge(1.38), hinge(height + 0.045), 0.036, enamel);
    for (const dy of [-0.034, 0.034])
      bar(
        hinge(height + dy - 0.006),
        hinge(height + dy + 0.006),
        0.041,
        graphite,
      );
    bar(hinge(height + 0.043), hinge(height + 0.052), 0.026, chrome);
    bar(
      hinge(height + 0.052),
      hinge(height + 0.058),
      0.014,
      graphite,
      0.014,
      6,
    );
    bar(v(0.19 * s, 1.444, -0.203), v(0.19 * s, 1.467, -0.203), 0.068, rubber);
    bar(v(0.19 * s, 1.467, -0.203), v(0.19 * s, 1.474, -0.203), 0.027, chrome);
    bar(v(0.19 * s, 1.455, -0.266), v(-0.671, 1.455, -0.133), 0.004, black);
    const arm = new T.Group();
    scene.add(arm);
    arm.position.copy(pivot);
    group = arm;
    const a = (x: number, y: number, z: number) => v(s * x, y, z).sub(pivot);
    const outer = a(0.46, 0.969, 0.12);
    tube(
      [
        v(0, height, 0),
        a(0.254, height, 0.112),
        a(0.254, 1.292, 0.112),
        a(0.46, 1.137, 0.12),
        a(0.46, 0.86, 0.12),
      ],
      0.025,
      enamel,
      0.079,
    );
    bar(v(0, height - 0.024, 0), v(0, height + 0.024, 0), 0.04, chrome);
    bar(a(0.46, 0.864, 0.12), a(0.46, 0.848, 0.12), 0.026, graphite);
    const end = a(0.242, 1.012, 0.193);
    const bottom = a(0.274, 0.858, 0.201),
      top = a(0.246, 0.966, 0.208);
    tube(
      [
        a(0.46, 0.856, 0.12),
        a(0.46, 0.77, 0.12),
        a(0.296, 0.77, 0.196),
        bottom,
        top,
      ],
      0.012,
      chrome,
      0.03,
    );
    bar(outer, end, 0.013, chrome);
    bolt(outer.x, 0.969, outer.z + 0.023);
    function grip(start: T.Vector3, end: T.Vector3) {
      const axis = end.clone().sub(start).normalize();
      const p = (u: number) => start.clone().lerp(end, u);
      bar(p(-0.035), p(0.035), 0.02, rubber);
      bar(p(0.95), p(1.035), 0.021, rubber);
      const handle = bar(p(0.035), p(0.95), 0.0185, gold, 0.0195, 28);
      for (let i = 0; i < 2; i++)
        bar(p(0.046 + i * 0.876), p(0.063 + i * 0.876), 0.02, graphite);
      // Keep the sleeve separate so grip selection never rebuilds the scene.
      group.remove(handle);
      return { handle, center: p(0.5), axis };
    }
    const horizontal = grip(outer.clone().lerp(end, 0.105), end);
    const vertical = grip(bottom, top);
    batch(arm);
    arm.add(horizontal.handle, vertical.handle);
    return { arm, s, horizontal, vertical };
  });
  batch(fixed);
  batch(stack);
  const athlete = createAthlete(scene);
  const frameRoom = gymStudio(scene);
  const camera = new T.PerspectiveCamera(24, 1, 0.05, 30);
  return (
    time: number,
    angle: number,
    elevation: number,
    figure: boolean,
    aspect: number,
    grip: Grip = "horizontal",
    detail = false,
  ) => {
    const t = time % 1;
    const progress =
      0.5 - 0.5 * Math.cos(Math.PI * (t < 0.42 ? t / 0.42 : (1 - t) / 0.58));
    athlete.breathe(progress);
    stack.position.y = progress * 0.208;
    athlete.visible = figure;
    for (const link of arms) {
      const { arm, s, horizontal, vertical } = link;
      arm.rotation.y = -s * 0.706 * progress;
      horizontal.handle.material = grip === "horizontal" ? gold : rubber;
      vertical.handle.material = grip === "vertical" ? gold : rubber;
      const { center, axis } = link[grip];
      athlete.pose(
        s,
        arm.localToWorld(center.clone()),
        axis.clone().applyQuaternion(arm.quaternion),
        grip,
      );
    }
    const target = detail ? v(0, 1.074, 0.211) : v(-0.128, 0.753, 0.153);
    const distance = (detail ? 1.99 : 3.76) * Math.max(1, 1.08 / aspect);
    frameRoom(angle, elevation, aspect, detail, figure);
    camera.aspect = aspect;
    camera.position
      .setFromSphericalCoords(distance * 1.31, Math.PI / 2 - elevation, angle)
      .add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    return camera;
  };
}
