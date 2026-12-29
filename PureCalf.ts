import { movingAthlete } from "./PressAthlete.ts";
import { gymStudio } from "./PressStudio.ts";
﻿import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const black = 0x20232b,
  gold = 0xffc320,
  chrome = 0xb6c1cc,
  pad = 0x30333b;

// Approximate photographed carriage geometry. Solve travel along the rails
// from the ankle circle and a constant hip-to-ankle distance.
const axis = v(0, 0.78, -0.626).normalize(),
  origin = v(0, 0.81, -0.12);
function ankleAt(angle: number) {
  return v(
    0,
    0.24 + 0.075 * Math.cos(angle) - 0.15 * Math.sin(angle),
    0.59 - 0.15 * Math.cos(angle) - 0.075 * Math.sin(angle),
  );
}
const reach = origin.distanceTo(ankleAt(1.02));
export function calfPose(t: number) {
  const angle = 1.02 - 0.32 * (1 - Math.cos(2 * Math.PI * t));
  const ankle = ankleAt(angle),
    delta = origin.clone().sub(ankle);
  const along = axis.dot(delta);
  const travel =
    Math.sqrt(along * along + reach * reach - delta.lengthSq()) - along;
  const hip = origin.clone().addScaledVector(axis, travel);
  const leg = hip.clone().sub(ankle);
  const knee = hip
    .clone()
    .lerp(ankle, 0.5)
    .addScaledVector(v(0, -leg.z, leg.y).normalize(), 0.055);
  return { hip, knee, ankle, angle, travel };
}

export function pureCalfScene(scene: T.Scene) {
  const room = gymStudio(scene, false);
  const athlete = movingAthlete(scene);
  const carriage = new T.Group();
  scene.add(carriage);
  const mats = new Map<number, T.MeshStandardMaterial>();
  function mesh(
    root: T.Object3D,
    g: T.BufferGeometry,
    c: number,
    p: T.Vector3,
  ) {
    let mat = mats.get(c);
    if (!mat) {
      mat = new T.MeshStandardMaterial({
        color: c,
        roughness: c === chrome ? 0.27 : 0.62,
        metalness: c === chrome ? 0.42 : 0.06,
      });
      mats.set(c, mat);
    }
    const m = new T.Mesh(g, mat);
    root.add(m);
    m.position.copy(p);
    return m;
  }
  function box(
    root: T.Object3D,
    p: T.Vector3,
    w: number,
    h: number,
    d: number,
    c: number,
    tilt = 0,
  ) {
    const m = mesh(
      root,
      new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.22),
      c,
      p,
    );
    m.rotation.x = tilt;
    return m;
  }
  function bar(
    root: T.Object3D,
    a: T.Vector3,
    b: T.Vector3,
    r: number,
    c: number,
    end = r,
  ) {
    const m = mesh(
      root,
      new T.CylinderGeometry(end, r, a.distanceTo(b), 32),
      c,
      a.clone().lerp(b, 0.5),
    );
    m.quaternion.setFromUnitVectors(v(0, 1), b.clone().sub(a).normalize());
    return m;
  }
  for (const z of [-0.72, 0.59])
    box(scene, v(0, 0.055, z), 1.04, 0.09, 0.09, black);
  box(scene, v(0, 0.055, 0.18), 1.04, 0.09, 0.09, black);
  box(scene, v(0, 0.145, 0.61), 0.53, 0.17, 0.065, black);
  bar(scene, v(-0.27, 0.219, 0.59), v(0.27, 0.219, 0.59), 0.022, chrome);
  box(carriage, v(0, 0.61, 0.006), 0.44, 0.085, 0.48, pad, 0.6);
  box(carriage, v(0, 1.024, -0.345), 0.46, 0.55, 0.09, pad, -0.31);
  box(carriage, v(0, 0.71, -0.25), 0.42, 0.09, 0.45, gold, 0.64);
  box(scene, v(0, 1.23, -0.76), 0.6, 0.08, 0.08, black);
  const limbs = [-1, 1].map((s) => {
    const x = s * 0.112;
    bar(carriage, v(s * 0.21, 0.545, -0.177), v(s * 0.21, 0.7, -0.15), 0.048, gold);
    box(scene, v(s * 0.48, 0.055, -0.06), 0.08, 0.09, 1.53, black);
    bar(
      scene,
      v(s * 0.267, 0.08, -0.72),
      v(s * 0.267, 1.23, -0.76),
      0.045,
      black,
    );
    bar(
      scene,
      v(s * 0.232, 0.1, 0.18),
      v(s * 0.232, 1.23, -0.726),
      0.023,
      chrome,
    );
    bar(
      carriage,
      v(s * 0.232, 0.45, -0.101),
      v(s * 0.232, 0.83, -0.406),
      0.049,
      gold,
    );
    bar(
      carriage,
      v(s * 0.18, 0.545, -0.177),
      v(s * 0.64, 0.545, -0.177),
      0.024,
      chrome,
    );
    for (const offset of [0.31, 0.36]) {
      bar(
        carriage,
        v(s * (offset - 0.024), 0.545, -0.177),
        v(s * (offset + 0.024), 0.545, -0.177),
        0.211,
        black,
      );
      bar(
        carriage,
        v(s * offset, 0.545, -0.177),
        v(s * (offset + 0.026), 0.545, -0.177),
        0.103,
        pad,
      );
    }
    bar(
      carriage,
      v(s * 0.19, 0.765, -0.226),
      v(s * 0.308, 0.765, -0.05),
      0.019,
      gold,
    );
    bar(
      carriage,
      v(s * 0.308, 0.765, -0.05),
      v(s * 0.308, 0.72, 0.166),
      0.021,
      black,
    );
    const hand = v(s * 0.308, 0.742, 0.067),
      elbow = v(s * 0.273, 0.969, -0.177),
      shoulder = v(s * 0.173, 1.256, -0.264);
    return (pose: ReturnType<typeof calfPose>) => {
      const shift = (point: T.Vector3) => point.clone().add(carriage.position);
      athlete.arm(s, shift(shoulder), shift(elbow), shift(hand), v(0,0,1), v(0,-1,0));
      athlete.leg(s, pose.hip.clone().setX(x), pose.knee.clone().setX(x),
        pose.ankle.clone().setX(x), v(0, Math.sin(pose.angle), Math.cos(pose.angle)));
    };
  });
  const camera = new T.PerspectiveCamera(36, 1, 0.05, 30);
  return (
    time: number,
    angle: number,
    elevation: number,
    figure: boolean,
    aspect: number,
  ) => {
    const pose = calfPose(time);
    carriage.position.copy(axis).multiplyScalar(pose.travel);
    room(angle, elevation, aspect, false, figure);
    athlete.mesh.visible = figure;
    athlete.torso(pose.hip, v(0,1.256,-0.264).add(carriage.position), v(0,0,1), pose.travel);
    for (const update of limbs) update(pose);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const r = 3.12 * Math.max(1, 1 / aspect);
    camera.position.set(
      r * Math.sin(angle),
      0.83 + r * Math.tan(elevation),
      r * Math.cos(angle),
    );
    camera.lookAt(0, 0.83, 0);
    return camera;
  };
}
