import { movingAthlete } from "./PressAthlete.ts";
import { gymStudio } from "./PressStudio.ts";
// Rotary plate-loaded press. Coordinates in metres, Z across the seat.
// Technogym Pure Strength brochure p.25 shows the linkage and rotary load path.
// Geometry and travel are illustrative, not factory dimensions.
import * as T from "three";

const V = (x: number, y: number, z = 0) => new T.Vector3(x, y, z);
const up = V(0, 1);
export function rotaryPress(scene: T.Scene) {
  const camera = new T.PerspectiveCamera(36, 1, 0.05, 30);
  const room = gymStudio(scene, false);
  const frame = 0x303947,
    yellow = 0xffbc14,
    steel = 0xa7b4c3,
    rubber = 0x171d28;
  const cube = new T.BoxGeometry(),
    ball = new T.SphereGeometry(1, 20, 14),
    tube = new T.CylinderGeometry(1, 1, 1, 24);
  const materials = new Map<number, T.MeshStandardMaterial>();
  function group(parent: T.Object3D, p = V(0, 0)) {
    const g = new T.Group();
    parent.add(g);
    g.position.copy(p);
    return g;
  }
  function part(
    parent: T.Object3D,
    geo: T.BufferGeometry,
    color: number,
    p: T.Vector3,
    x: number,
    y: number,
    z: number,
  ) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: color === steel ? 0.36 : 0.68,
          metalness: color === steel ? 0.42 : 0,
        }),
      );
    const m = new T.Mesh(geo, materials.get(color));
    parent.add(m);
    m.position.copy(p);
    m.scale.set(x, y, z);
    return m;
  }
  function bar(
    parent: T.Object3D,
    a: T.Vector3,
    b: T.Vector3,
    width: number,
    color: number,
    depth = width,
  ) {
    const m = part(parent, cube, color, a, width, a.distanceTo(b), depth);
    m.position.lerp(b, 0.5);
    m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    return m;
  }
  function disk(
    parent: T.Object3D,
    p: T.Vector3,
    r: number,
    w: number,
    color: number,
  ) {
    const m = part(parent, tube, color, p, r, w, r);
    m.rotation.x = Math.PI / 2;
    return m;
  }
  const pivot = V(1.24, 0.25);
  const arm = group(scene, pivot);
  const plate = group(arm, V(-0.66, 0.75));
  const athlete = movingAthlete(scene);
  // Rig faces +Z, while the footplate is forward along +X.
  athlete.mesh.rotation.y = Math.PI / 2;
  const local = (p: T.Vector3) => V(-p.z, p.y, p.x);
  const hip = V(0, 0.49);
  const shoulder = V(-0.44, 0.86);
  for (const x of [-0.65, 1.24])
    part(scene, cube, frame, V(x, 0.05), 0.13, 0.1, 1);
  for (const side of [-1, 1]) {
    const z = side * 0.28;
    bar(scene, V(-0.72, 0.1, z), V(1.34, 0.1, z), 0.085, frame);
    bar(scene, V(1.24, 0.1, z), V(1.24, 0.25, z), 0.13, frame);
    disk(scene, V(1.24, 0.25, z), 0.065, 0.11, steel);
    bar(scene, V(-0.65, 0.1, z), V(-0.58, 0.65, z), 0.065, frame);
    bar(scene, V(-0.58, 0.65, z), V(0.1, 0.32, z), 0.065, frame);
    bar(scene, V(0.1, 0.32, z), V(0.1, 0.1, z), 0.07, frame);
    // Sleeves and plates are rigidly attached to the lower arm.
    disk(arm, V(-0.51, 0.19, side * 0.44), 0.025, 0.69, steel);
    for (let i = 0; i < 3; i++)
      disk(arm, V(-0.51, 0.19, side * (0.4 + i * 0.052)), 0.205, 0.047, rubber);
    disk(arm, V(-0.51, 0.19, side * 0.53), 0.063, 0.014, frame);
    part(plate, cube, steel, V(-0.046, 0, side * 0.19), 0.018, 0.55, 0.365);
    for (let i = -3; i <= 3; i++)
      part(
        plate,
        ball,
        rubber,
        V(-0.056, i * 0.072, side * 0.19),
        0.004,
        0.016,
        0.135 - Math.abs(i) * 0.02,
      );
  }
  bar(arm, V(0, 0), V(-0.51, 0.19), 0.14, yellow, 0.19);
  bar(arm, V(-0.51, 0.19), V(-0.32, 0.42), 0.13, yellow, 0.18);
  bar(arm, V(0, 0), V(-0.32, 0.42), 0.16, yellow, 0.2);
  bar(arm, V(-0.32, 0.42), V(-0.66, 0.75), 0.12, yellow, 0.16);
  disk(arm, V(-0.66, 0.75), 0.055, 0.33, frame);
  part(plate, cube, frame, V(0, 0), 0.08, 0.61, 0.8);
  bar(scene, V(-0.16, 0.35), V(0.19, 0.37), 0.085, rubber, 0.48);
  bar(scene, V(-0.14, 0.36), V(-0.8, 0.91), 0.11, rubber, 0.48);
  const legs = [-1, 1].map((side) => {
    const hand = V(0.025, 0.43, side * 0.32),
      elbow = V(-0.3, 0.51, side * 0.31);
    bar(scene, V(0.025, 0.13, side * 0.32), hand, 0.04, frame);
    bar(
      scene,
      V(-0.09, 0.43, side * 0.32),
      V(0.135, 0.43, side * 0.32),
      0.036,
      steel,
    );
    athlete.arm(-side, local(V(-0.44, 0.86, side * 0.19)), local(elbow),
      local(hand), V(0,0,1), V(0,-1));
    const z = side * 0.131;
    const ankle = V(-0.157, -0.063, z);
    const base = V(0, 0.49, z);
    return () => {
      const end = ankle.clone().applyMatrix4(plate.matrixWorld);
      const axis = end.clone().sub(base);
      const bend = Math.sqrt(0.49 ** 2 - axis.lengthSq() / 4);
      const joint = base.clone()
        .lerp(end, 0.5)
        .addScaledVector(V(-axis.y, axis.x).normalize(), bend);
      const toe = V(0,1).transformDirection(plate.matrixWorld);
      athlete.leg(-side, local(base), local(joint), local(end), local(toe));
    };
  });
  return (
    t: number,
    angle: number,
    elevation: number,
    figure: boolean,
    aspect: number,
  ) => {
    const phase = t % 1;
    const u = phase < 0.42 ? phase / 0.42 : (1 - phase) / 0.58;
    const press = 0.5 - 0.5 * Math.cos(Math.PI * u);
    arm.rotation.z = -0.355 * press;
    plate.rotation.z = 0.14 + 0.4 * press - arm.rotation.z;
    plate.updateWorldMatrix(true, false);
    room(angle, elevation, aspect, false, figure);
    athlete.mesh.visible = figure;
    athlete.torso(local(hip), local(shoulder), V(0,0,1), press);
    legs.forEach((update) => update());
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const target = V(0.25, 0.72);
    const radius = Math.max(3.2, 4.35 / aspect);
    camera.position
      .copy(target)
      .addScaledVector(
        V(
          Math.cos(angle) * Math.cos(elevation),
          Math.sin(elevation),
          Math.sin(angle) * Math.cos(elevation),
        ),
        radius,
      );
    camera.lookAt(target);
    return camera;
  };
}
