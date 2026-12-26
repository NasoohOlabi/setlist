import { selectionScene } from "./SelectionScene.ts";
import React, { useEffect, useRef, useState } from "react";
import { Text, View, Pressable, PanResponder } from "react-native";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import * as T from "three";
import { s } from "./ui";
import { cableIds, selectionModels, type GuideId } from "./guides.ts";

const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const up = vec(0, 1, 0);
const pulleyExercises: GuideId[] = [...cableIds, "lat", "row"];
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
function createDemo(gl: ExpoWebGLRenderingContext, id: GuideId) {
  const w = gl.drawingBufferWidth,
    h = gl.drawingBufferHeight;
  const canvas = {
    width: w,
    height: h,
    style: {},
    addEventListener() {},
    removeEventListener() {},
    getContext: () => gl,
  } as unknown as HTMLCanvasElement;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: false });
  return createExerciseScene(id, w / h, renderer, () => gl.endFrameEXP());
}
export function createExerciseScene(
  id: GuideId,
  aspect: number,
  renderer: Pick<T.WebGLRenderer, "render" | "dispose">,
  endFrame: () => void,
) {
  const scene = new T.Scene();
  if (selectionModels[id] || id === "legPress") {
    const pose = selectionScene(scene, id === "legCurl", id === "legPress");
    return {
      draw(t: number, angle: number, elevation: number, figure: boolean) {
        renderer.render(scene, pose(t, angle, elevation, figure, aspect));
        endFrame();
      },
      dispose() {
        const materials = new Set<T.Material>();
        scene.traverse((obj) => {
          if (obj instanceof T.Mesh) {
            obj.geometry.dispose();
            materials.add(obj.material);
          }
        });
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
    cable: link(0.009, 0xb5c2d4, true),
    grip: link(0.016, yellow, true),
  }));
  parent = scene;
  const bar = link(0.019, dark);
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

  if (!pulleyExercises.includes(id)) {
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
    const z = assisted ? 0.65 : -0.59;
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
      if (!preacher && id !== "calf")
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
        preacher ? 0.205 : -0.24,
      );
      if (sitting && id !== "abs" && id !== "calf") {
        link(0.032, frame)(vec(side * 0.24, 0.12, -0.4), pivot);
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
            if (pull) c = vec(side * 0.365, 2.3, 0.09);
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
              floor
                ? vec(side * 0.6, 0, -1)
                : vec(side * (pull || id === "shoulder" ? 1 : 0.42), -1, -0.38),
            );
            if (["pec", "chest", "shoulder"].includes(id)) lever(pivot, c);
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
  const dual = id === "fly" || id === "cablePress",
    low = ["hammer", "curl", "lateral"].includes(id);
  const seated = id === "row" || id === "lat",
    kneel = id === "crunch";
  const base = seated ? 0.53 : kneel ? 0.54 : 0.97;
  const behind = dual || id === "overhead";
  const height = low
    ? 0.18
    : id === "row"
      ? 0.74
      : id === "facePull"
        ? 1.61
        : id === "cablePress"
          ? 1.42
          : id === "fly"
            ? 1.74
            : 2.08;
  const depth = behind
    ? -0.95
    : id === "lat"
      ? 0.62
      : id === "row"
        ? 1.35
        : id === "lateral"
          ? 0.43
          : 1.04;
  const towers = (dual ? [-0.98, 0.98] : [id === "lateral" ? -1 : 0]).map(
    (x) => {
      block(x, 0.05, depth, 0.67, 0.1, 0.76, dark);
      for (const side of [-1, 1])
        block(x + side * 0.246, 1.13, depth, 0.05, 2.17, 0.08, dark);
      block(x, 2.19, depth, 0.54, 0.08, 0.15, steel);
      for (const side of [-1, 1])
        block(x + side * 0.105, 1.12, depth, 0.014, 2.08, 0.014, steel);
      const plates = Array.from({ length: 10 }, (_, i) =>
        block(x, 0.15 + 0.045 * i, depth, 0.37, 0.039, 0.18, dark),
      );
      const outlet = vec(
        x,
        height,
        id === "lat" ? 0.14 : depth + (behind ? 0.19 : -0.19),
      );
      block(
        x,
        height,
        (depth + outlet.z) / 2,
        0.07,
        0.07,
        Math.abs(depth - outlet.z),
        steel,
      );
      oval(0.065, 0.065, 0.065, yellow).position.copy(outlet);
      return { outlet, plates };
    },
  );
  if (dual) block(0, 2.2, depth, 2, 0.07, 0.1, dark);
  if (seated) {
    block(0, 0.417, 0, 0.49, 0.09, 0.55, dark);
    block(0, 0.2, 0, 0.1, 0.4, 0.1, steel);
  }
  if (kneel) block(0, 0.02, -0.16, 0.65, 0.04, 0.84, shirt);
  const cable = link(0.009, 0xb5c2d4);
  const rope = [
    "facePull",
    "hammer",
    "ropePushdown",
    "overhead",
    "crunch",
    "row",
  ].includes(id);
  const lateral = id === "lateral";

  function draw(t: number, angle: number, elevation: number, figure: boolean) {
    body.visible = figure;
    const p = (1 - Math.cos(t * Math.PI * 2)) / 2;
    const tilt = kneel
      ? 0.28 + 0.67 * p
      : id === "straight"
        ? 0.24
        : behind
          ? 0.12
          : 0;
    const spine = vec(0, Math.cos(tilt), Math.sin(tilt));
    const hip = vec(0, base, 0),
      chest = hip.clone().addScaledVector(spine, 0.5);
    hips.position.copy(hip);
    torso.position.copy(hip).lerp(chest, 0.59);
    torso.rotation.x = tilt;
    neck(chest, chest.clone().addScaledVector(spine, 0.14));
    head.position.copy(chest).addScaledVector(spine, 0.215);
    nose.position
      .copy(head.position)
      .add(vec(0, -0.11 * Math.sin(tilt), 0.115 * Math.cos(tilt)));
    const hands = limbs.map(
      ({ side, upper, sleeve, fore, joint, hand, thigh, shin, shoe }, i) => {
        const leg = vec(side * 0.115, base, 0);
        const knee = vec(
          side * 0.145,
          kneel ? 0.105 : seated ? 0.52 : 0.53,
          kneel ? 0.09 : seated ? 0.43 : 0.055,
        );
        const ankle = vec(
          side * 0.17,
          id === "row" ? 0.23 : 0.095,
          kneel ? -0.35 : id === "row" ? 0.78 : seated ? 0.43 : side * 0.12,
        );
        thigh(leg, knee);
        shin(knee, ankle);
        shoe.position.copy(ankle);
        shoe.position.z += kneel ? -0.05 : 0.065;
        const a = chest.clone().add(vec(side * 0.2, 0, 0));
        let b: T.Vector3, c: T.Vector3;
        if (
          ["pushdown", "ropePushdown", "curl", "hammer", "overhead"].includes(
            id,
          )
        ) {
          const over = id === "overhead",
            curl = id === "curl" || id === "hammer";
          const theta = over
            ? -1.6 - 1.83 * p
            : curl
              ? 0.22 + 2.42 * p
              : 1.72 - 1.6 * p;
          b = a.clone().add(over ? vec(0, 0.305, 0.11) : vec(0, -0.32, 0.04));
          c = b
            .clone()
            .add(
              vec(
                id === "ropePushdown" ? side * 0.04 * p : 0,
                -0.32 * Math.cos(theta),
                0.32 * Math.sin(theta),
              ),
            );
        } else if (id === "straight" || lateral) {
          const theta =
            lateral && i === 0 ? 0 : lateral ? 0.08 + 1.43 * p : 1.72 - 1.4 * p;
          const dir = vec(
            lateral ? side * Math.sin(theta) : 0,
            -Math.cos(theta),
            lateral ? 0.1 : Math.sin(theta),
          ).normalize();
          b = a.clone().addScaledVector(dir, 0.322);
          c = b.clone().addScaledVector(dir, 0.32);
        } else {
          const reach = (x: number, y: number, z: number) =>
            a.clone().add(vec(side * x, y, z));
          if (id === "facePull")
            c = reach(-0.14 + 0.24 * p, 0.045 + 0.13 * p, 0.615 - 0.49 * p);
          else if (id === "lat") c = reach(0.163, 0.578 - 0.62 * p, 0.165);
          else if (id === "row")
            c = reach(-0.102, -0.13 - 0.09 * p, 0.61 - 0.425 * p);
          else if (id === "fly") {
            const theta = 0.08 + 1.65 * p;
            c = reach(
              0.61 * Math.cos(theta) - 0.054 * p,
              -0.09,
              0.61 * Math.sin(theta),
            );
          } else if (kneel)
            c = reach(
              -0.07,
              0.145 * Math.cos(tilt),
              0.13 + 0.14 * Math.sin(tilt),
            );
          else c = reach(0.096 - 0.16 * p, -0.11, 0.12 + 0.5 * p);
          b = elbow(
            a,
            c,
            vec(
              side * (id === "facePull" ? 1 : 0.27),
              kneel ? -0.4 : id === "facePull" ? 0 : -1,
              id === "row" ? -1 : kneel ? 0.8 : -0.35,
            ),
          );
        }
        upper(a, b);
        sleeve(a, a.clone().lerp(b, 0.43));
        joint.position.copy(b);
        fore(b, c);
        hand.position.copy(c);
        return c;
      },
    );
    const center = hands[0].clone().lerp(hands[1], 0.5);
    const outlet = towers[0].outlet;
    if (dual || lateral) {
      towers.forEach(({ outlet }, i) =>
        limbs[i].cable(outlet, hands[lateral ? 1 : i]),
      );
    } else if (rope) {
      const knot = center.clone().lerp(outlet, 0.23);
      cable(outlet, knot);
      hands.forEach((h, i) => limbs[i].grip(knot, h));
    } else {
      bar(hands[0], hands[1]);
      cable(outlet, center);
    }
    for (const tower of towers)
      tower.plates
        .slice(6)
        .forEach((m, i) => (m.position.y = 0.42 + 0.045 * i + p * 0.22));
    render(angle, elevation);
  }
  return { draw, dispose };
}
export function Motion({ id }: { id: GuideId }) {
  const selection = !!selectionModels[id] || id === "legPress";
  // Look past the uprights so the bar, elbows and knee pad stay visible.
  const initialAngle =
    id === "pullup" || id === "freePull" ? 2.45 : selection ? 1.02 : 1.09;
  const [figure, setFigure] = useState(true);
  const visible = useRef(true),
    elevation = useRef(0.135),
    dirty = useRef(true);
  const dispose = useRef(() => {}),
    angle = useRef(initialAngle),
    paused = useRef(false);
  const [playing, play] = useState(true),
    [error, fail] = useState(false);
  const drag = React.useMemo(() => {
    let x = 0,
      y = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 5 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        x = angle.current;
        y = elevation.current;
      },
      onPanResponderMove: (_, g) => {
        angle.current = x - g.dx * 0.013;
        elevation.current = Math.min(0.86, Math.max(0.03, y + g.dy * 0.007));
        dirty.current = true;
      },
    });
  }, []);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      dispose.current();
    };
  }, []);
  function start(gl: ExpoWebGLRenderingContext) {
    if (!mounted.current) return;
    dispose.current();
    try {
      const demo = createDemo(gl, id);
      let frame = 0,
        t = 0,
        last = 0,
        rendered = NaN;
      function loop(ms: number) {
        if (!paused.current) t += Math.min(ms - last, 80) / 4000;
        last = ms;
        try {
          if (dirty.current || !paused.current || rendered !== angle.current) {
            dirty.current = false;
            demo.draw(t, angle.current, elevation.current, visible.current);
            rendered = angle.current;
          }
        } catch (err) {
          console.warn("Exercise animation", String(err));
          fail(true);
          return;
        }
        frame = requestAnimationFrame(loop);
      }
      frame = requestAnimationFrame(loop);
      dispose.current = () => {
        cancelAnimationFrame(frame);
        demo.dispose();
      };
    } catch (err) {
      console.warn("Exercise animation", String(err));
      fail(true);
    }
  }
  const tool = (label: string, press: () => void, highlight = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={press}
      style={{
        paddingHorizontal: 12,
        minHeight: 42,
        justifyContent: "center",
        borderRadius: 24,
        backgroundColor: "#292a30",
      }}
    >
      <Text
        style={{
          fontWeight: "700",
          fontSize: 13,
          color: highlight ? "#ffcf38" : "white",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View
      style={{
        backgroundColor: "#141519",
        paddingBottom: 4,
        borderRadius: 14,
      }}
    >
      {error ? (
        <>
          <Text style={s.white}>
            3D unavailable. Open the guide for written instructions.
          </Text>
        </>
      ) : (
        <>
          <View {...drag.panHandlers} collapsable={false}>
            <GLView
              style={{ height: 266 }}
              onContextCreate={start}
              msaaSamples={0}
            />
          </View>
          <Text
            style={{
              fontSize: 12,
              textAlign: "center",
              color: "#b8b8c2",
              marginBottom: 8,
            }}
          >
            Drag to rotate
          </Text>
          <View style={[s.row, { justifyContent: "space-between", gap: 3 }]}>
            {tool(playing ? "Pause" : "Play", () => {
              paused.current = playing;
              play(!playing);
            })}
            {tool(
              figure ? "Hide figure" : "Show figure",
              () => {
                visible.current = !figure;
                setFigure(!figure);
                dirty.current = true;
              },
              true,
            )}
            {tool("Reset view", () => {
              angle.current = initialAngle;
              elevation.current = 0.135;
              dirty.current = true;
            })}
          </View>
        </>
      )}
    </View>
  );
}
