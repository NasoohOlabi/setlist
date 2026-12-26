import * as T from "three";
import { catalog, modelFor, type Model } from "./catalog.ts";
import type { GuideId } from "./guides.ts";
import { selectionScene } from "./SelectionScene.ts";
import { machineScene } from "./MachineScene.ts";

export type MotionId = Model | GuideId;
export function defaultAngle(id: MotionId) {
  const model = modelFor(id);
  return model
    ? catalog[model].angle
    : id === "pullup" || id === "freePull"
      ? 2.45
      : 1.09;
}
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const up = vec(0, 1, 0);
// All distances in metres. Solve for a bent elbow between two fixed-length bones.
function elbow(
  shoulder: T.Vector3,
  hand: T.Vector3,
  pole: T.Vector3,
  length = 0.325,
) {
  const axis = hand.clone().sub(shoulder);
  const distance = axis.length();
  axis.normalize();
  const bend = pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  return shoulder
    .clone()
    .lerp(hand, 0.5)
    .addScaledVector(
      bend,
      Math.sqrt(Math.max(0, length ** 2 - (distance / 2) ** 2)),
    );
}
export function createExerciseScene(
  id: MotionId,
  aspect: number,
  renderer: Pick<T.WebGLRenderer, "render" | "dispose">,
  endFrame: () => void,
) {
  const scene = new T.Scene();
  const model = modelFor(id);
  if (model) {
    const pose =
      model === "M990" || model === "M991" || model === "M951"
        ? selectionScene(scene, model === "M990", model === "M951")
        : machineScene(scene, model);
    return {
      draw(t: number, angle: number, elevation: number, figure: boolean) {
        renderer.render(scene, pose(t, angle, elevation, figure, aspect));
        endFrame();
      },
      dispose() {
        const materials = new Set<T.Material>();
        const geometries = new Set<T.BufferGeometry>();
        scene.traverse((obj) => {
          if (obj instanceof T.Mesh) {
            geometries.add(obj.geometry);
            materials.add(obj.material);
          }
        });
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        renderer.dispose();
      },
    };
  }
  scene.background = new T.Color(0x141519);
  const camera = new T.PerspectiveCamera(36, aspect, 0.05, 30);
  scene.add(new T.HemisphereLight(0xffffff, 0x98aaca, 2));
  const sun = new T.DirectionalLight(0xfff8ec, 2.4);
  sun.position.set(3, 5, 4);
  scene.add(sun);
  const materials = new Map<number, T.MeshStandardMaterial>();
  const dark = 0x465269,
    steel = 0x73869b,
    shirt = 0x2053bc,
    skin = 0xc08460,
    yellow = 0xffbb27;
  const box = new T.BoxGeometry(),
    sphere = new T.SphereGeometry(1, 18, 14),
    rod = new T.CylinderGeometry(1, 1, 1, 14);
  let parent: T.Object3D = scene;
  function mesh(geo: T.BufferGeometry, color: number) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({ color, roughness: 0.7 }),
      );
    const m = new T.Mesh(geo, materials.get(color));
    parent.add(m);
    return m;
  }
  function block(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    color: number,
  ) {
    const m = mesh(box, color);
    m.position.set(x, y, z);
    m.scale.set(a, b, c);
    return m;
  }
  function oval(a: number, b: number, c: number, color: number) {
    const m = mesh(sphere, color);
    m.scale.set(a, b, c);
    return m;
  }
  function link(radius: number, color: number, equipment = false) {
    const m = mesh(rod, color);
    if (equipment) scene.add(m);
    m.visible = false;
    return (a: T.Vector3, b: T.Vector3) => {
      m.visible = true;
      const dir = b.clone().sub(a);
      m.position.copy(a).lerp(b, 0.5);
      m.scale.set(radius, dir.length(), radius);
      m.quaternion.setFromUnitVectors(up, dir.normalize());
    };
  }
  block(0, -0.055, 0, 3.8, 0.1, 3.7, 0x30333c);
  const body = new T.Group();
  scene.add(body);
  parent = body;
  const head = oval(0.103, 0.14, 0.116, skin),
    nose = oval(0.023, 0.026, 0.027, skin);
  const torso = oval(0.207, 0.304, 0.133, shirt),
    hips = oval(0.18, 0.135, 0.14, dark);
  const neck = link(0.068, skin);
  const limbs = [-1, 1].map((side) => ({
    side,
    upper: link(0.059, skin),
    sleeve: link(0.073, shirt),
    fore: link(0.048, skin),
    joint: oval(0.052, 0.052, 0.052, skin),
    hand: oval(0.053, 0.065, 0.05, skin),
    thigh: link(0.087, dark),
    shin: link(0.063, steel),
    shoe: oval(0.069, 0.055, 0.14, dark),
    grip: link(0.016, yellow, true),
  }));
  parent = scene;

  function render(
    angle: number,
    elevation: number,
    center = 1.08,
    distance = 4.15,
  ) {
    const radius = distance * Math.max(1, 1.08 / camera.aspect);
    camera.position.set(
      radius * Math.sin(angle),
      center + radius * Math.tan(elevation),
      radius * Math.cos(angle),
    );
    camera.lookAt(0, center, 0);
    renderer.render(scene, camera);
    endFrame();
  }
  function dispose() {
    box.dispose();
    sphere.dispose();
    rod.dispose();
    materials.forEach((m) => m.dispose());
    renderer.dispose();
  }

  {
    const pull = id === "pullup" || id === "freePull";
    const assisted = id === "pullup",
      floor = id === "pushup",
      walk = id === "walk",
      dumbbell = id === "dumbbell";
    const sitting = !pull && !floor && !walk && !dumbbell;
    const preacher = id === "machineCurl" || id === "triceps";
    const padColor = 0x202634,
      frame = 0xabb7c4;
    const sides = [-1, 1];
    // Guided stack behind the seat, or in front of the kneeling pull-up carriage.
    const back = id === "upperBack";
    const z = back ? 0.96 : assisted ? 0.65 : -0.59;
    const plates: T.Mesh[] = [];
    if (sitting || assisted) {
      block(0, 0.05, z, 0.69, 0.1, 0.48, dark);
      for (const side of sides) {
        block(side * 0.26, 0.91, z, 0.068, 1.76, 0.11, frame);
        block(side * 0.105, 0.9, z, 0.017, 1.68, 0.017, steel);
        block(side * 0.26, 0.055, 0, 0.07, 0.09, 1.42, steel);
      }
      block(0, 1.8, z, 0.59, 0.12, 0.19, dark);
      for (let j = 0; j < 12; j++) {
        const plate = block(0, 0.14 + 0.041 * j, z, 0.39, 0.036, 0.16, dark);
        if (j >= 7) plates.push(plate);
      }
      block(0.14, 0.37, z + 0.09, 0.08, 0.029, 0.045, yellow);
    }
    const pad = assisted
      ? block(0, 0, 0.01, 0.46, 0.085, 0.36, padColor)
      : id === "calf"
        ? block(0, 0, 0.36, 0.51, 0.1, 0.17, padColor)
        : id === "abs"
          ? block(0, 0, 0, 0.56, 0.14, 0.12, padColor)
          : undefined;
    const carriage = link(0.044, frame);
    if (pull) {
      for (const side of sides) {
        block(side * 0.58, 1.17, 0.23, 0.07, 2.34, 0.1, frame);
        block(side * 0.58, 0.05, 0, 0.11, 0.1, 1.15, dark);
        block(side * 0.58, 2.31, 0.155, 0.07, 0.07, 0.26, steel);
        if (assisted) {
          block(side * 0.45, 0.34, 0.15, 0.23, 0.065, 0.37, padColor);
          block(side * 0.45, 0.62, 0.34, 0.23, 0.065, 0.29, dark);
          block(side * 0.45, 1.36, 0.1, 0.05, 0.05, 0.47, steel);
        }
      }
      link(0.022, steel)(vec(-0.62, 2.3, 0.09), vec(0.62, 2.3, 0.09));
    }
    if (sitting) {
      block(0, 0.42, 0, 0.49, 0.1, 0.47, padColor);
      block(0, 0.21, 0, 0.12, 0.42, 0.12, frame);
      if (back) {
        block(0, 0.94, 0.18, 0.29, 0.34, 0.09, padColor);
        block(0, 0.53, 0.21, 0.06, 0.8, 0.06, frame);
      } else if (!preacher && id !== "calf")
        block(0, 0.86, -0.18, 0.39, 0.8, 0.09, padColor);
      if (preacher)
        block(0, 0.82, 0.22, 0.55, 0.09, 0.24, padColor).rotation.x = 0.64;
      if (id === "calf") block(0, 0.055, 0.55, 0.55, 0.11, 0.14, steel);
    }
    if (walk) {
      block(0, 0.085, 0, 0.88, 0.17, 1.98, steel);
      block(0, 0.17, 0, 0.69, 0.02, 1.9, padColor);
      for (const side of sides) {
        block(side * 0.41, 0.74, 0.72, 0.065, 1.2, 0.09, frame);
        block(side * 0.41, 1.19, 0.47, 0.06, 0.06, 0.62, dark);
      }
      block(0, 1.41, 0.7, 0.76, 0.35, 0.08, dark).rotation.x = -0.48;
      block(0, 1.41, 0.65, 0.41, 0.19, 0.02, shirt).rotation.x = -0.48;
    }
    const arms = sides.map((side) => {
      const pivot = vec(
        side * (preacher ? 0.2 : 0.48),
        preacher ? 0.78 : id === "pec" ? 1.64 : 0.68,
        back ? 0.72 : preacher ? 0.205 : -0.24,
      );
      if (sitting && id !== "abs" && id !== "calf") {
        link(0.032, frame)(vec(side * 0.24, 0.12, back ? 0.87 : -0.4), pivot);
        oval(0.06, 0.06, 0.06, yellow).position.copy(pivot);
      }
      return {
        pivot,
        lever: link(0.027, steel),
        weights: dumbbell
          ? sides.map(() => oval(0.045, 0.094, 0.094, dark))
          : [],
      };
    });
    function draw(
      t: number,
      angle: number,
      elevation: number,
      figure: boolean,
    ) {
      body.visible = figure;
      const phase = t * Math.PI * 2 * (walk ? 3 : 1),
        p = (1 - Math.cos(phase)) / 2;
      const tilt = floor ? 1.49 - 0.31 * p : id === "abs" ? 0.13 + 0.71 * p : 0;
      const spine = vec(0, Math.cos(tilt), Math.sin(tilt));
      const hip = pull
        ? vec(0, 1.18 + 0.57 * p, -0.035)
        : floor
          ? vec(0, 0.12 + 0.95 * spine.y, -0.92 + 0.95 * spine.z)
          : vec(
              0,
              walk ? 1.13 + 0.024 * Math.cos(2 * phase) : sitting ? 0.55 : 0.97,
              0,
            );
      const chest = hip.clone().addScaledVector(spine, 0.5);
      hips.position.copy(hip);
      torso.position.copy(hip).lerp(chest, 0.59);
      torso.rotation.x = head.rotation.x = tilt;
      neck(chest, chest.clone().addScaledVector(spine, 0.14));
      head.position.copy(chest).addScaledVector(spine, 0.215);
      nose.position
        .copy(head.position)
        .add(vec(0, -0.11 * spine.z, 0.115 * spine.y));
      plates.forEach(
        (m, j) =>
          (m.position.y =
            0.14 + 0.041 * (7 + j) + 0.23 * (assisted ? 1 - p : p)),
      );
      if (pad) {
        if (assisted) pad.position.y = hip.y - 0.57;
        else if (id === "calf") pad.position.y = 0.67 + 0.084 * p;
        else pad.position.copy(chest).add(vec(0, -0.1, 0.15));
        carriage(
          vec(0, assisted ? pad.position.y : 0.19, assisted ? 0.55 : 0.73),
          pad.position,
        );
      }
      limbs.forEach(
        (
          { side, upper, sleeve, fore, joint, hand, thigh, shin, shoe, grip },
          i,
        ) => {
          const swing = side * Math.sin(phase);
          const leg = hip.clone().add(vec(side * 0.115, 0, 0));
          let ankle = vec(side * 0.145, 0.085, sitting ? 0.44 : 0.04);
          let knee = vec(side * 0.13, 0.54, sitting ? 0.43 : 0.055);
          if (pull) {
            knee = leg.clone().add(vec(0, -0.44, 0.05));
            ankle = knee
              .clone()
              .add(vec(0, assisted ? 0.035 : -0.39, assisted ? -0.43 : -0.19));
          } else if (floor) {
            ankle.set(side * 0.14, 0.12, -0.92);
            knee = leg.clone().lerp(ankle, 0.5);
            shoe.rotation.x = 1.18;
          } else if (walk) {
            ankle.set(
              side * 0.14,
              0.25 + 0.13 * Math.max(0, side * Math.cos(phase)),
              0.32 * swing,
            );
            knee = elbow(leg, ankle, vec(0, 0, 1), 0.47);
          } else if (id === "calf") {
            ankle.y = 0.16 + 0.088 * p;
            ankle.z = 0.44 + 0.033 * p;
            knee.y += 0.084 * p;
            shoe.rotation.x = 0.72 * p;
          }
          thigh(leg, knee);
          shin(knee, ankle);
          shoe.position
            .copy(ankle)
            .add(vec(0, -0.024, id === "pullup" ? -0.05 : 0.063));
          const a = chest.clone().add(vec(side * 0.2, 0, 0));
          let c: T.Vector3, b: T.Vector3;
          const { pivot, lever, weights } = arms[i];
          if (preacher || dumbbell) {
            b = preacher ? pivot : a.clone().add(vec(0, -0.32, 0.035));
            const theta = preacher
              ? 0.94 + 1.93 * (id === "triceps" ? 1 - p : p)
              : 0.18 + 2.49 * p;
            c = b
              .clone()
              .add(vec(0, -0.32 * Math.cos(theta), 0.32 * Math.sin(theta)));
            if (preacher) lever(b, c);
            weights.forEach((m, j) =>
              m.position.copy(c).add(vec(sides[j] * 0.115, 0, 0)),
            );
          } else {
            if (back)
              c = a
                .clone()
                .add(vec(side * (0.08 + 0.1 * p), -0.08, 0.61 - 0.4 * p));
            else if (pull) c = vec(side * 0.365, 2.3, 0.09);
            else if (floor) c = vec(side * 0.29, 0.048, 0.48);
            else if (walk)
              c = a.clone().add(vec(0, -0.55, 0.09 - 0.245 * swing));
            else if (id === "pec") {
              const theta = 0.15 + 1.63 * p;
              c = a
                .clone()
                .add(
                  vec(
                    side * 0.61 * Math.cos(theta),
                    -0.06,
                    0.61 * Math.sin(theta),
                  ),
                );
            } else if (id === "chest")
              c = a
                .clone()
                .add(vec(side * 0.09 * (1 - p), -0.07, 0.16 + 0.47 * p));
            else if (id === "shoulder")
              c = a
                .clone()
                .add(vec(side * (0.21 - 0.15 * p), 0.06 + 0.56 * p, 0.09));
            else if (id === "abs")
              c = chest.clone().add(vec(side * 0.26, -0.1, 0.15));
            else c = vec(side * 0.22, 0.71 + 0.084 * p, 0.36);
            b = elbow(
              a,
              c,
              back
                ? vec(side, -0.35, -0.6)
                : floor
                  ? vec(side * 0.6, 0, -1)
                  : vec(
                      side * (pull || id === "shoulder" ? 1 : 0.42),
                      -1,
                      -0.38,
                    ),
            );
            if (["upperBack", "pec", "chest", "shoulder"].includes(id))
              lever(pivot, c);
          }
          if (!walk && !floor) {
            const axis = id === "pec" ? vec(0, 0.105, 0) : vec(0.102, 0, 0);
            grip(c.clone().sub(axis), c.clone().add(axis));
          }
          upper(a, b);
          sleeve(a, a.clone().lerp(b, 0.43));
          fore(b, c);
          joint.position.copy(b);
          hand.position.copy(c);
        },
      );
      render(
        angle,
        elevation,
        pull ? 1.27 : floor ? 0.4 : sitting ? 0.91 : 1.04,
        pull ? 4.65 : floor ? 3.22 : sitting ? 3.65 : 3.98,
      );
    }
    return { draw, dispose };
  }
}
