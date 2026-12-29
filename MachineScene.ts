import { upperBackFrame, upperBackLever } from "./UpperBack.ts";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { MotionId } from "./ExerciseScene.ts";
import { movingAthlete } from "./PressAthlete.ts";
import { finishFrame, gymStudio, fitCamera } from "./PressStudio.ts";

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
type V = T.Vector3;
const up = v(0, 1, 0),
  sides = [-1, 1];
const steel = 0x969da4,
  black = 0x1b2029,
  trim = 0x47515f,
  pad = 0x67252d,
  gold = 0xffb400;
const { sin, cos } = Math;

// Two equal links, with the bend oriented toward the pole.
function joint(a: V, b: V, pole: V, length = 0.325) {
  const d = b.clone().sub(a),
    h = Math.sqrt(Math.max(0, length ** 2 - d.lengthSq() / 4));
  d.normalize();
  return a
    .clone()
    .lerp(b, 0.5)
    .addScaledVector(pole.clone().projectOnPlane(d).normalize(), h);
}

type Model = import("./catalog.ts").Model;
const leverRig: Partial<Record<Model, Model>> = {
  PureChest: "M970", PureShoulder: "M969", PureIncline: "M965",
  PureRow: "M980", PureLat: "M949", PureCurl: "M979",
};
export function machineScene(scene: T.Scene, model: MotionId) {
  const id = leverRig[model as Model] ?? model;
  const linear = model === "PureLinear";
  const legPress = linear || model === "PureLeg";
  const standingCurl = model === "PureCurl";
  const loaded = model.startsWith("Pure");
  const room = gymStudio(scene, false);
  const athlete = movingAthlete(scene);
  const bounds: T.Box3[] = [];
  let measure = true;
  function include(point: V, radius: number) {
    if (measure)
      bounds.push(
        new T.Box3(point.clone(), point.clone()).expandByScalar(radius),
      );
  }
  const ball = new T.SphereGeometry(1, 16, 12),
    cylinder = new T.CylinderGeometry(1, 1, 1, 20);
  const materials = new Map<number, T.MeshStandardMaterial>();
  // Each model emits a fixed sequence of parts. Reuse its meshes and buffers across frames.
  const parts: T.Mesh[] = [];
  let index = 0;
  function part(pos: V, color: number, geometry?: T.BufferGeometry, size?: V) {
    let m = parts[index++];
    if (!m) {
      let mat = materials.get(color);
      if (!mat) {
        mat = new T.MeshStandardMaterial({
          color,
          roughness: color === steel ? 0.33 : color === pad ? 0.78 : 0.58,
          metalness: color === steel ? 0.59 : 0.07,
        });
        if (color === steel || color === trim) finishFrame(mat);
        materials.set(color, mat);
      }
      const g =
        geometry ??
        new RoundedBoxGeometry(
          size!.x,
          size!.y,
          size!.z,
          2,
          Math.min(0.04, size!.x * 0.4, size!.y * 0.4, size!.z * 0.4),
        );
      m = new T.Mesh(g, mat);
      parts.push(m);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
    }
    m.position.copy(pos);
    return m;
  }
  function box(
    pos: V,
    x: number,
    y: number,
    z: number,
    c = steel,
    tilt = 0,
    yaw = 0,
  ) {
    const mesh = part(pos, c, undefined, v(x, y, z));
    mesh.rotation.set(tilt, yaw, 0, "YXZ");
    return mesh;
  }
  function rod(a: V, b: V, r = 0.031, c = steel) {
    const delta = b.clone().sub(a);
    const m = part(a.clone().lerp(b, 0.5), c, cylinder);
    m.scale.set(r, delta.length(), r);
    m.quaternion.setFromUnitVectors(up, delta.normalize());
  }
  function span(center: V, half: V, r: number, c: number) {
    rod(center.clone().sub(half), center.clone().add(half), r, c);
  }
  function sphere(pos: V, r: number, c = gold) {
    const m = part(pos, c, ball);
    m.scale.setScalar(r);
    return m;
  }
  function cable(from: V, to: V) {
    rod(from, to, 0.008, 0x798696);
  }
  function tower(
    x: number,
    z: number,
    height: number,
    lift: number,
    open = false,
  ) {
    const w = open ? 0.21 : 0.28;
    if (!open) {
      box(
        v(x, height * 0.475, z - 0.085),
        2 * w - 0.015,
        height * 0.89,
        0.11,
        trim,
      );
      for (const s of sides) {
        box(
          v(x + s * 0.203, height * 0.47, z + 0.026),
          0.089,
          height * 0.8,
          0.138,
          black,
        );
        box(
          v(x + s * 0.062, height * 0.902, z + 0.089),
          0.078,
          0.011,
          0.007,
          trim,
        );
      }
      box(v(x, height * 0.92, z + 0.01), 0.31, 0.16, 0.15, black);
      box(v(x, height * 0.94, z + 0.086), 0.137, 0.026, 0.008, gold);
    }
    for (const s of sides) {
      const col = x + s * w;
      rod(v(col, 0.06, z), v(col, height - 0.12, z), open ? 0.026 : 0.041);
      const corner = v(col, height - 0.12, z);
      for (let i = 1; i <= 5; i++) {
        const a = (i * Math.PI) / 10;
        const next = v(
          col - 0.085 * s * (1 - cos(a)),
          height - 0.12 + 0.085 * sin(a),
          z,
        );
        rod(corner, next, open ? 0.026 : 0.041);
        corner.copy(next);
      }
      rod(
        v(x + s * 0.11, 0.07, z + 0.042),
        v(x + s * 0.11, height - 0.16, z + 0.042),
        0.011,
      );
      box(v(col, 0.044, z), 0.1, 0.088, 0.36, black);
    }
    span(v(x, height - 0.035, z), v(w - 0.08), 0.04, steel);
    box(v(x, 0.09, z), w * 2, 0.065, 0.185);
    for (let i = 0; i < 11; i++) {
      const y = 0.15 + 0.036 * i + (i >= 6 ? lift : 0);
      box(v(x, y, z + 0.04), 0.32, 0.032, 0.143, black);
      span(v(x, y, z + 0.114), v(0, 0, 0.003), 0.008, trim);
    }
    span(v(x, 0.366 + lift, z + 0.14), v(0, 0, 0.032), 0.014, gold);
    span(v(x, 0.366 + lift, z + 0.166), v(0, 0, 0.009), 0.021, gold);
    cable(v(x, 0.52 + lift, z + 0.04), v(x, height - 0.08, z + 0.04));
  }
  function freeWeight(c: V, width: number, r: number) {
    span(c, v(width), 0.016, steel);
    for (const s of sides) {
      const end = c.clone().add(v(s * (width - 0.065)));
      span(end, v(0.04), r, black);
      span(end, v(0.042), r * 0.87, 0x11151c);
      span(end, v(0.044), r * 0.64, trim);
      span(end, v(0.046), r * 0.44, black);
      span(end, v(0.049), 0.024, gold);
    }
  }
  function plate(hub: V, side: number) {
    const center = hub.clone().add(v(side * 0.145));
    span(center, v(0.16), 0.023, steel);
    span(center, v(0.031), 0.184, black);
    span(center, v(0.033), 0.13, trim);
    span(center, v(0.036), 0.054, gold);
  }
  function treadmill(phase: number) {
    box(v(0, 0.098, 0), 0.858, 0.129, 2.035, trim);
    box(v(0, 0.17, 0), 0.673, 0.025, 1.959, black);
    box(v(0, 0.21, 0.885), 0.835, 0.169, 0.347, black, -0.17);
    for (let i = 0; i < 8; i++) {
      const travel = (i + 1 - ((phase / Math.PI) % 1)) * 0.201;
      box(v(0, 0.183, travel - 0.973), 0.63, 0.002, 0.006, 0x353942);
    }
    for (const s of sides) {
      const x = 0.398 * s;
      box(v(x, 0.178, -0.084), 0.12, 0.071, 1.826, steel);
      box(v(x, 0.211, -0.108), 0.077, 0.018, 1.676, black);
      for (const z of [-0.863, 0.83])
        box(v(x, 0.034, z), 0.113, 0.068, 0.181, black);
      rod(v(x, 0.185, 0.829), v(x, 1.238, 0.57), 0.048);
      rod(v(x, 1.24, 0.57), v(x, 1.15, 0.048), 0.032, black);
      rod(v(x, 1.24, 0.57), v(x * 0.55, 1.18, 0.586), 0.042, trim);
      sphere(v(x, 1.15, 0.048), 0.032, steel);
      span(v(s * 0.164, 1.16, 0.47), v(0.111), 0.023, black);
      rod(v(s * 0.252, 1.16, 0.47), v(x, 1.24, 0.57), 0.024);
    }
    box(v(0, 1.369, 0.607), 0.674, 0.426, 0.108, black, -0.47);
    box(v(0, 1.38, 0.67), 0.486, 0.248, 0.041, trim, -0.47);
    for (let i = 0; i < 7; i++)
      box(
        v(0, 1.331 + i * 0.015, 0.721 - i * 0.0075),
        0.31,
        0.006,
        0.009,
        black,
        -0.47,
      );
    box(v(0, 1.471, 0.651), 0.108, 0.019, 0.01, gold, -0.47);
    box(v(0, 1.413, 0.519), 0.442, 0.218, 0.019, 0x164460, -0.47);
    for (let i = 0; i < 14; i++) {
      const h = 0.025 + 0.035 * (1 + sin(i * 0.46));
      box(
        v(-0.18 + i * 0.027, 1.351 + h * 0.445, 0.537 - h * 0.227),
        0.015,
        h,
        0.004,
        0x65cfea,
        -0.47,
      );
    }
    for (const s of sides)
      box(v(s * 0.136, 1.256, 0.59), 0.134, 0.028, 0.018, trim, -0.47);
    span(v(0, 1.237, 0.58), v(0, 0.012, 0.024), 0.035, 0xd53523);
  }

  // Saved guides without a Selection equivalent share the same equipment
  // builder, camera, contact targets and skinned athlete.
  function guide(
    id: "walk" | "calf" | "freePull" | "dumbbell" | "pushup",
    p: number,
    phase: number,
  ) {
    const walk = id === "walk",
      pull = id === "freePull",
      floor = id === "pushup",
      seated = id === "calf";
    const tilt = floor ? 1.21 + 0.277 * p : walk ? 0.055 : 0;
    const spine = v(0, cos(tilt), sin(tilt));
    const hip = floor
      ? v(0, 0.189, -0.91).addScaledVector(spine, 0.872)
      : v(
          0,
          walk
            ? 1.118 + 0.02 * cos(phase * 2)
            : pull
              ? 1.204 + 0.429 * p
              : seated
                ? 0.56
                : 0.967,
          0,
        );
    const chest = hip.clone().addScaledVector(spine, 0.487);
    athlete.torso(
      hip,
      chest,
      v(0, -sin(tilt), cos(tilt)),
      p,
      -0.075,
      floor ? tilt : 0,
    );
    include(chest.clone().addScaledVector(spine, 0.245), 0.149);
    include(hip, 0.15);
    if (walk) treadmill(phase);
    if (floor) box(v(0, 0.008, -0.15), 0.79, 0.016, 2.04, black);
    if (seated) {
      tower(-0.76, -0.105, 1.34, 0.182 * p);
      rod(v(-0.76, 0.086, -0.105), v(0, 0.086, 0), 0.038);
      box(v(0, 0.433, 0), 0.48, 0.104, 0.42, pad);
      rod(v(0, 0.055, 0), v(0, 0.398, 0), 0.057);
      rod(v(0, 0.073, 0), v(0, 0.073, 0.589), 0.044);
      box(v(0, 0.095, 0.589), 0.5, 0.143, 0.133, trim);
      box(v(0, 0.665 + 0.074 * p, 0.365), 0.48, 0.118, 0.165, pad);
      rod(v(0, 0.092, 0.592), v(0, 0.685 + 0.074 * p, 0.365), 0.037);
      span(v(0, 0.749 + 0.074 * p, 0.365), v(0.286), 0.023, steel);
    }
    if (pull) span(v(0, 2.3, 0.148), v(0.644), 0.019, steel);
    for (const s of sides) {
      const h = hip.clone().add(v(s * 0.11)),
        a = chest.clone().add(v(s * 0.196));
      let ankle = v(s * 0.14, 0.091, 0),
        knee = joint(h, ankle, v(0, 0, 1), 0.446),
        toe = v(0, 0, 1);
      let pole = v(s * 0.19, -0.2, -1),
        thumb = v(s),
        hand: V,
        elbow: V;
      if (walk) {
        const swing = s * sin(phase),
          recovery = Math.max(0, s * cos(phase));
        ankle = v(s * 0.104, 0.274 + 0.109 * recovery ** 2, 0.269 * swing);
        knee = joint(h, ankle, v(0, 0, 1), 0.445);
        toe.applyAxisAngle(v(1), 0.29 * recovery - 0.094 * swing);
        elbow = a
          .clone()
          .add(
            v(
              s * 0.038,
              -0.297 + 0.018 * swing * swing,
              -0.037 - 0.114 * swing,
            ),
          );
        hand = elbow
          .clone()
          .add(v(s * 0.015, -0.283 - 0.048 * swing, 0.128 - 0.119 * swing));
        thumb = v(0, 0, 1);
      } else if (pull) {
        const x = s * 0.618;
        box(v(x, 1.168, 0.148), 0.082, 2.336, 0.08, steel);
        span(v(x, 0.05, 0.148), v(0, 0, 0.59), 0.049, trim);
        knee = h.clone().add(v(0, -0.441, 0.012));
        ankle = knee.clone().add(v(0, -0.377, -0.214));
        toe = v(0, -0.44, 1);
        hand = v(s * 0.356, 2.3, 0.148);
        pole = v(s, -1, -0.38);
        thumb = v(-s);
        elbow = joint(a, hand, pole);
        span(hand, v(0.135), 0.022, black);
      } else if (floor) {
        ankle = v(s * 0.13, 0.189, -0.91);
        knee = h.clone().lerp(ankle, 0.5);
        toe = v(0, -0.889, 0.46);
        hand = v(s * 0.293, 0.064, 0.412);
        thumb = v(0, 0, 1);
        pole = v(s * 0.62, 0, -1);
        elbow = joint(a, hand, pole, 0.316);
      } else if (seated) {
        const pitch = 0.462 * p;
        toe = v(0, -sin(pitch), cos(pitch));
        ankle = v(
          s * 0.139,
          0.257 + 0.161 * sin(pitch),
          0.589 - 0.161 * cos(pitch),
        );
        knee = v(s * 0.139, 0.562 + 0.074 * p, 0.428);
        hand = v(s * 0.197, 0.749 + 0.074 * p, 0.365);
        thumb = v(-s);
        elbow = joint(a, hand, pole);
        span(hand, v(0.084), 0.026, black);
      } else {
        const theta = 0.219 + 2.25 * p;
        elbow = a.clone().add(v(s * 0.077, -0.304, 0.028));
        hand = elbow
          .clone()
          .add(v(s * 0.038, -0.338 * cos(theta), 0.338 * sin(theta)));
        freeWeight(hand, 0.154, 0.094);
      }
      athlete.leg(s, h, knee, ankle, toe);
      athlete.arm(
        s,
        a,
        elbow,
        hand,
        thumb,
        pole,
        id === "dumbbell" || walk ? v(1) : undefined,
      );
      include(ankle, 0.094);
      include(ankle.clone().addScaledVector(toe, 0.156), 0.077);
      include(elbow, 0.085);
      include(hand, 0.073);
    }
  }

  function pose(p: number, phase: number) {
    index = 0;
    if (
      id === "walk" ||
      id === "freePull" ||
      id === "pushup" ||
      id === "dumbbell" ||
      id === "calf"
    ) {
      guide(id, p, phase);
      return;
    }
    const bench = id.startsWith("P"),
      squat = id === "M953",
      chin = id === "M987",
      hipSide = id === "M967",
      glute = id === "M979",
      spread = id === "M917" || id === "M918",
      calf = id === "M915",
      lat = id === "M912",
      pulley = id === "M914",
      back = id === "M980",
      rehab = id === "M959",
      jungle = id === "M982",
      ercolina = id === "M928" || rehab,
      cross = id === "M924",
      radiant = id === "Radiant",
      standing = hipSide || glute || squat || cross || ercolina || jungle,
      crunch = id === "M957" || id === "M983",
      twist = id === "M950",
      lumbar = id === "M958",
      rack = id === "P919" || id === "P922" || id === "P924",
      dumbbells = id === "P920" || id === "P914",
      scott = id === "P917",
      prone = id === "P925",
      curlBench = id === "P915",
      curls = id === "M992" || id === "M945",
      press = id === "M965" || id === "M970",
      overhead = id === "M969" || id === "P922",
      traction = id === "M971" || id === "M949";
    const incline = id === "P919" || id === "P920",
      flat = id === "P914" || id === "P924";
    function torsoTilt() {
      if (legPress) return linear ? -0.78 : -0.42;
      if (flat) return -Math.PI / 2;
      if (incline) return -0.89;
      if (curlBench) return -1.65 + 0.54 * p;
      if (prone) return 1.57 - 0.79 * p;
      if (crunch) return 0.06 + 0.63 * p;
      if (lumbar) return 0.54 - 0.6 * p;
      if (glute) return 0.32;
      if (squat) return 0.09 + 0.31 * p;
      if (scott) return 0.24;
      if (id === "M965") return -0.33;
      if (press || overhead || curls || id === "M971") return -0.15;
      return 0;
    }
    const tilt = torsoTilt();
    const yaw = twist ? -0.65 + 1.3 * p : 0;
    const hip = squat
      ? v(0, 0.965 - 0.39 * p, -0.07 - 0.175 * p)
      : chin
        ? v(0, 1.18 + 0.45 * p, 0)
        : prone
          ? v(0, 0.71, 0)
          : standing
            ? v(0, 0.966 + (hipSide || glute ? 0.08 : 0), 0)
            : v(0, curlBench ? 0.64 : 0.56, 0);
    const local = (x: number, y: number, z: number) =>
      v(x, y, z).applyAxisAngle(v(1), tilt).applyAxisAngle(up, yaw);
    const at = (x: number, y: number, z: number) =>
      hip.clone().add(local(x, y, z));
    const shoulder = at(0, 0.51, 0);
    const lift = 0.235 * p;
    // Chassis and weight stacks. Front-facing stations leave clearance for the feet.
    if (id === "M946") {
      upperBackFrame(p, rod, box, (points, radius, color) =>
        part(v(), color, parts[index]?.geometry ??
          new T.TubeGeometry(new T.CatmullRomCurve3(points), 40, radius, 12)),
      );
    } else if (!loaded && !bench && !squat && !ercolina && !cross && !radiant && !jungle) {
      const front = lat || chin || spread;
      const x = front ? 0 : -0.775,
        z = lat ? 0.89 : chin ? 0.64 : spread ? 1.03 : pulley ? 0.58 : -0.12;
      tower(
        x,
        z,
        lat ? 2.16 : chin ? 2.42 : spread ? 1.22 : pulley ? 1.8 : 1.5,
        chin ? 0.38 * (1 - p) : lift,
      );
      rod(v(x, 0.1, z), v(0, 0.1, 0), 0.046);
    }
    if (id !== "M946" && !standing && !chin && !prone) {
      box(
        v(0, 0.438, 0),
        0.43,
        0.094,
        pulley ? 0.76 : 0.39,
        pad,
        curlBench ? 0.12 : 0,
      );
      rod(v(0, 0.065, 0), v(0, 0.4, 0), 0.051);
      span(v(0, 0.053, 0), v(0.285), 0.046, steel);
      box(v(0.075, 0.32, 0), 0.12, 0.033, 0.039, gold);
    }
    if (bench && !scott && !prone) {
      const t = curlBench ? -1.71 : tilt;
      const base = v(0, curlBench ? 0.44 : 0.42, -0.11);
      const top = base.clone().add(v(0, 0.83 * cos(t), 0.83 * sin(t)));
      box(base.clone().lerp(top, 0.5), 0.345, 0.84, 0.107, pad, t);
      rod(base, top, 0.033);
      rod(v(0, 0.07, 0), v(0, 0.07, top.z), 0.042);
      rod(v(0, 0.07, top.z), base.clone().lerp(top, 0.82), 0.037);
      span(v(0, 0.057, top.z), v(0.32), 0.041, steel);
      if (rack) {
        for (const s of sides) {
          const z = shoulder.z - 0.19;
          const h = flat ? 1.24 : incline ? 1.46 : 1.75;
          rod(v(s * 0.565, 0.045, z), v(s * 0.565, h, z - 0.06), 0.039);
          rod(v(s * 0.565, 0.045, z), v(0, 0.07, 0), 0.036);
          for (const y of [h - 0.19, h - 0.38])
            box(v(s * 0.565, y, z), 0.069, 0.055, 0.18, black);
        }
      }
    } else if (
      legPress ||
      press ||
      overhead ||
      id === "M993" ||
      id === "M913" ||
      id === "M971" ||
      curls ||
      calf ||
      spread ||
      lumbar ||
      crunch ||
      radiant
    ) {
      const high = lumbar || crunch ? 0.24 : 0.68;
      const start = v(0, 0.48, -0.17),
        end = start
          .clone()
          .add(v(0, high * cos(tilt), high * sin(lumbar || crunch ? 0 : tilt)));
      rod(v(0, 0.18, 0), start, 0.04);
      box(
        start.clone().lerp(end, 0.5),
        0.335,
        high,
        0.104,
        pad,
        lumbar || crunch ? 0 : tilt,
      );
      if (high > 0.5)
        box(
          end.clone().add(v(0, 0.11, 0.11 * sin(tilt))),
          0.258,
          0.2,
          0.11,
          pad,
          tilt,
        );
    }
    if (back || id === "M949" || scott) {
      rod(v(0, 0.12, 0), v(0, 0.86, 0.245), 0.037);
      box(
        v(0, scott ? 0.865 : 0.954, scott ? 0.315 : 0.21),
        scott ? 0.61 : 0.24,
        scott ? 0.35 : 0.31,
        0.105,
        pad,
        scott ? -0.95 : 0,
      );
    }
    if (lat || id === "M949") {
      span(v(0, 0.665, 0.31), v(0.27), 0.068, pad);
      rod(v(0, 0.665, 0.31), v(0, 0.12, 0.43));
    }
    if (lat) {
      rod(v(0, 2.12, 0.89), v(0, 2.12, 0.205), 0.04);
      span(v(0, 2.065, 0.205), v(0.028), 0.077, black);
    }
    if (pulley || calf) {
      rod(v(0, 0.12, 0), v(0, 0.12, 1), 0.044);
      span(v(0, 0.115, 1), v(0.295), 0.046, steel);
      if (pulley) {
        rod(v(0, 0.12, 1), v(0, 0.46, 1));
        span(v(0, 0.46, 1), v(0.037), 0.07, black);
        cable(v(0, 0.46, 1), v(-0.775, 0.46, 0.58));
      }
    }
    if (cross || radiant) {
      const x = cross ? 1.37 : 1.02,
        z = cross ? -0.48 : -0.34;
      for (const s of sides) tower(s * x, z, 2.35, lift, true);
      span(v(0, 2.306, z), v(x), 0.041, steel);
      if (radiant) {
        span(v(0, 0.09, z), v(x), 0.05, steel);
        span(v(0, 0.32, 0.49), v(0.24), 0.072, pad);
        rod(v(0, 0.14, 0), v(0, 0.32, 0.49));
      }
    }
    if (ercolina || jungle) {
      const z = jungle ? 1.18 : 0.91;
      tower(0, z, 2.32, lift, true);
      if (jungle) {
        for (const s of sides) {
          tower(s * 0.55, z + 0.35, 2.32, 0, true);
          rod(v(0, 2.28, z), v(s * 0.55, 2.28, z + 0.35));
          rod(v(s * 0.55, 2.28, z + 0.35), v(s * 0.93, 2.28, z + 0.35));
          cable(v(s * 0.93, 2.28, z + 0.35), v(s * 0.93, 1.9, z + 0.35));
          span(v(s * 0.93, 1.9, z + 0.35), v(0.17), 0.018, black);
        }
        rod(v(0, 2.28, z), v(0, 2.28, 0.6));
      } else {
        rod(v(0, 0.08, 0.72), v(0, 2.25, 0.72), 0.02);
        box(v(0, rehab ? 1.0 : 0.15, 0.72), 0.145, 0.125, 0.14, trim);
        box(v(0.075, rehab ? 1.0 : 0.15, 0.72), 0.063, 0.028, 0.032, gold);
      }
    }

    if (chin) {
      box(v(0, hip.y - 0.545, 0), 0.5, 0.105, 0.43, pad);
      rod(v(0, hip.y - 0.54, 0), v(0, hip.y - 0.54, 0.62), 0.041);
      rod(v(0, 2.38, 0.64), v(0, 2.38, 0.162), 0.05);
      span(v(0, 2.3, 0.162), v(0.53), 0.025, black);
      for (const s of sides) {
        box(v(s * 0.42, 0.23, 0), 0.24, 0.083, 0.46, trim);
        rod(v(s * 0.42, 0.23, 0), v(s * 0.42, 0.13, 0.61));
        span(v(s * 0.32, 1.32, 0.19), v(0, 0, 0.39), 0.025, black);
        rod(v(s * 0.32, 1.32, 0.58), v(s * 0.32, 1.32, 0.65));
      }
    }
    if (squat) {
      for (const s of sides) {
        const x = s * 0.77;
        span(v(x, 0.05, 0.05), v(0, 0, 0.64), 0.05, steel);
        rod(v(x, 0.06, -0.07), v(x, 2.31, -0.07), 0.027);
        rod(v(x, 0.06, 0.58), v(x, 2.31, -0.07), 0.046);
        box(v(x, hip.y + 0.48, -0.07), 0.116, 0.19, 0.12, trim);
        for (let i = 0; i < 6; i++)
          box(
            v(x, 0.39 + 0.26 * i, 0.58 - (0.65 * (0.39 + 0.26 * i)) / 2.31),
            0.095,
            0.055,
            0.16,
            black,
          );
      }
      span(v(0, 2.31, -0.07), v(0.78), 0.045, steel);
      freeWeight(v(0, hip.y + 0.48, -0.07), 1, 0.19);
    }
    if (glute || hipSide) {
      box(v(0, 0.045, 0), 0.83, 0.09, 0.63, trim);
      if (glute) {
        rod(v(0, 0.12, 0.43), v(0, 1.09, 0.24), 0.038);
        box(v(0, 1.04, 0.205), 0.37, 0.19, 0.15, pad);
      }
    }
    if (prone) {
      rod(v(0, 0.055, -0.73), v(0, 0.055, 0.25), 0.044);
      span(v(0, 0.06, -0.73), v(0.35), 0.043, steel);
      span(v(0, 0.06, 0.25), v(0.35), 0.043, steel);
      rod(v(0, 0.055, -0.62), v(0, 0.555, 0), 0.045);
      rod(v(0, 0.055, 0.21), v(0, 0.442, -0.111));
      box(v(0, 0.53, -0.04), 0.48, 0.13, 0.25, pad, 0.77);
      box(v(0, 0.097, -0.665), 0.46, 0.08, 0.23, trim, 0.77);
      span(v(0, 0.25, -0.61), v(0.26), 0.065, pad);
    }
    if (curlBench) {
      rod(v(0, 0.08, 0), v(0, 0.75, 0.51), 0.038);
      for (const y of [0.48, 0.78]) span(v(0, y, 0.49), v(0.235), 0.073, pad);
    }
    if (crunch || lumbar || twist) {
      const axle = v(0, 0.65, -0.19);
      const roller = at(0, 0.405, -0.18);
      span(roller, local(0.23, 0, 0), 0.082, pad);
      rod(v(0, 0.11, 0), axle, 0.041);
      rod(axle, roller, 0.036);
      if (twist) {
        span(v(0, 0.24, 0), v(0, 0.076, 0), 0.235, trim);
        for (const s of sides)
          box(v(s * 0.206, 0.585, 0.285), 0.081, 0.256, 0.203, pad);
      }
    }
    // The torso and shoulder frame move together. All handles are drawn from the hand targets.
    athlete.torso(
      hip,
      shoulder,
      local(0, 0, 1),
      p,
      -0.07 - (standing || incline || press ? tilt * 0.62 : 0),
      bench && !scott ? (prone ? 0.85 : tilt * 0.78) : tilt * 0.22,
    );
    include(hip, 0.14);
    include(at(0, 0.744, 0.02), 0.145);
    const hands: V[] = [];
    for (const s of sides) {
      const leg = hip.clone().add(v(s * 0.106)),
        a = at(s * 0.201, 0.51, 0);
      let knee = leg.clone().add(v(s * 0.03, -0.034, 0.444)),
        ankle = knee.clone().add(v(0, -0.435, 0.012));
      let toe = v(0, 0, 0.154);
      if (id === "M946") {
        knee.x = ankle.x = s * 0.175;
      }
      if (standing) {
        ankle = v(s * 0.145, hipSide || glute ? 0.181 : 0.091, 0);
        knee = joint(leg, ankle, v(0, 0, 1), 0.447);
        if (squat) {
          ankle.z = 0.09;
          knee = joint(leg, ankle, v(0, 0, 1), 0.45);
        }
        if (standingCurl && s === 1) {
          knee = leg.clone().add(v(0, -0.44, 0.055));
          const angle = 0.08 + 1.36 * p;
          ankle = knee.clone().add(v(0, -0.44 * cos(angle), -0.44 * sin(angle)));
          toe = v(0, -0.154 * sin(angle), 0.154 * cos(angle));
          const roller = ankle.clone().add(v(0, 0.099 * sin(angle), -0.099 * cos(angle)));
          const pivot = knee.clone().add(v(0.28));
          const tip = roller.clone().add(v(0.28));
          rod(v(pivot.x, 0.06, pivot.z), pivot);
          rod(pivot, tip, 0.036, gold);
          rod(tip, roller);
          span(roller, v(0.11), 0.068, pad);
          plate(tip, s);
        } else if ((glute || hipSide) && s === 1) {
          const theta = 0.06 + 0.68 * p;
          const direction = glute
            ? v(0, -cos(theta), -sin(theta))
            : v(sin(theta), -cos(theta), 0);
          knee = leg.clone().addScaledVector(direction, 0.445);
          ankle = knee.clone().addScaledVector(direction, 0.44);
          const roller = leg
            .clone()
            .lerp(knee, 0.81)
            .add(glute ? v(0, 0, -0.133) : v(0.133, 0, 0));
          const pivot = hipSide ? v(0.108, hip.y, -0.24) : v(0.373, hip.y, 0);
          const tip = roller.clone().add(hipSide ? v(0, 0, -0.24) : v(0.265));
          rod(v(pivot.x, 0.09, pivot.z), pivot, 0.038);
          rod(pivot, tip, 0.037);
          rod(tip, roller, 0.024);
          sphere(pivot, 0.052);
          span(roller, hipSide ? v(0, 0, 0.117) : v(0.115), 0.072, pad);
        }
      } else if (legPress) {
        const angle = linear ? Math.PI / 4 : 0.18;
        const axis = v(0, sin(angle), cos(angle));
        const pivot = v(s * 0.39, 0.09, 0.86);
        const swing = -0.51 + 0.59 * p;
        const hub = linear
          ? v(s * 0.39, hip.y, 0).addScaledVector(axis, 0.57 + 0.365 * p)
          : pivot.clone().add(v(0, 0.67 * cos(swing), 0.67 * sin(swing)));
        const foot = hub.clone().add(v(-s * 0.25));
        ankle = foot.clone().addScaledVector(axis, -0.083);
        knee = joint(leg, ankle, v(0, cos(angle), -sin(angle)), 0.445);
        toe = v(0, 0.15 * cos(angle), -0.15 * sin(angle));
        if (linear) {
          const base = v(s * 0.39, hip.y, 0);
          const top = base.clone().addScaledVector(axis, 1.23);
          rod(base, top, 0.032);
          rod(top, v(top.x, 0.06, top.z));
          rod(base, v(base.x, 0.06, 0));
        } else rod(pivot, hub, 0.044, gold);
        rod(v(s * 0.39, 0.06, 0), v(s * 0.39, 0.06, 1.03), 0.045);
        rod(hub, foot);
        box(foot, 0.275, 0.42, 0.048, trim, -angle);
        plate(hub, s);
      } else if (spread) {
        const theta = 0.129 + 0.73 * (id === "M917" ? 1 - p : p);
        const dir = v(s * sin(theta), 0, cos(theta));
        knee = leg.clone().addScaledVector(dir, 0.445);
        ankle = knee
          .clone()
          .add(v(0, -0.427, 0))
          .addScaledVector(dir, 0.115);
        toe = dir.clone().multiplyScalar(0.155);
        const outer = (id === "M917" ? -1 : 1) * s;
        const contact = knee
          .clone()
          .add(
            v(outer * 0.126 * cos(theta), 0, -outer * s * 0.126 * sin(theta)),
          );
        box(contact, 0.089, 0.254, 0.196, pad, 0, s * theta);
        const step = ankle.clone().add(v(0, -0.12, 0));
        rod(v(s * 0.09, 0.24, 0), step);
        rod(step, contact);
        span(step, dir.clone().multiplyScalar(0.122), 0.036, black);
      } else if (calf || pulley) {
        ankle = v(s * 0.143, calf ? 0.478 : 0.28, calf ? 0.863 : 0.824);
        knee = joint(leg, ankle, v(0, 1, 0), 0.445);
        const theta = calf ? -0.15 + 0.59 * p : 0.48;
        toe = v(0, 0.165 * cos(theta), 0.165 * sin(theta));
        const foot = ankle
          .clone()
          .add(v(0, -0.116 * sin(theta), 0.116 * cos(theta)))
          .addScaledVector(toe, 0.65);
        box(foot, 0.205, 0.317, 0.062, trim, theta);
        rod(v(s * 0.146, 0.12, 1), foot);
      } else if (chin) {
        knee = leg.clone().add(v(0, -0.43, 0.107));
        ankle = knee.clone().add(v(0, 0.025, -0.436));
        toe = v(0, -0.143, 0);
      } else if (prone) {
        knee = leg.clone().add(v(0, -0.277, -0.347));
        ankle = knee.clone().add(v(0, -0.276, -0.344));
        toe = v(0, -0.113, 0.105);
      } else if (curlBench) {
        knee = v(s * 0.13, 0.797, 0.418);
        ankle = v(s * 0.13, 0.387, 0.59);
      } else if (id === "M983") {
        const theta = 0.49 * p;
        knee = leg.clone().add(v(0, 0.442 * sin(theta), 0.442 * cos(theta)));
        ankle = knee.clone().add(v(0, -0.44 * cos(theta), 0.44 * sin(theta)));
        const roller = ankle.clone().add(v(0, 0.01, -0.093));
        span(roller, v(0.103), 0.068, pad);
        rod(v(0, 0.294, 0), roller);
      }
      athlete.leg(s, leg, knee, ankle, toe);
      include(knee, 0.09);
      include(ankle, 0.095);
      include(ankle.clone().add(toe), 0.078);

      let hand = v(s * (spread ? 0.306 : 0.253), 0.565, spread ? 0.018 : 0.144),
        elbow: V | undefined;
      let pole = v(s * 0.48, -1, -0.4);
      const pivotArm = (pivot: V, tip: V, base: V) => {
        rod(base, pivot, 0.036);
        span(pivot, v(0.045), 0.077, trim);
        span(pivot, v(0.049), 0.038, black);
        span(pivot, v(0.053), 0.019, gold);
        rod(pivot, tip, 0.029, loaded ? gold : steel);
        if (loaded) {
          // A pull-down raises the counter-arm on the far side of the pivot.
          const hub = pivot.clone().lerp(tip, traction ? -0.6 : 0.74);
          if (traction) rod(pivot, hub, 0.033, gold);
          plate(hub, s);
        }
      };
      if (press || overhead || rack || dumbbells || radiant) {
        const vertical = overhead || rack || dumbbells;
        const rise = vertical
          ? 0.16 + 0.441 * p
          : id === "M965"
            ? 0.018 + 0.284 * p
            : -0.066 + 0.026 * p;
        const reach = vertical
          ? flat
            ? 0.091 - 0.08 * p
            : incline
              ? 0.19 - 0.084 * p
              : 0.185 - 0.082 * p
          : 0.139 + (id === "M965" ? 0.353 : 0.458) * p;
        hand = shoulder
          .clone()
          .add(v(s * (rack ? 0.32 : 0.352 - 0.111 * p), rise, reach));
        pole = v(s, -0.76, -0.55);
        if (rack || dumbbells) {
          if (dumbbells) freeWeight(hand, 0.135, 0.089);
        } else if (radiant) {
          const port = v(s * 1.02, 1.01, -0.34);
          box(port, 0.124, 0.135, 0.16, trim);
          cable(port, hand);
        } else {
          const pivot = overhead
            ? v(s * 0.46, 1.07, -0.49)
            : v(s * 0.459, 1.632, id === "M965" ? -0.235 : 0.258);
          // Swing a rigid lever in its vertical plane. The handle can converge laterally.
          const radius = overhead ? 0.692 : id === "M965" ? 0.607 : 0.677;
          if (overhead)
            hand.z = pivot.z + Math.sqrt(radius ** 2 - (hand.y - pivot.y) ** 2);
          else
            hand.y = pivot.y - Math.sqrt(radius ** 2 - (hand.z - pivot.z) ** 2);
          const grip = v(pivot.x, hand.y, hand.z);
          pivotArm(pivot, grip, v(s * 0.26, 0.08, -0.386));
          rod(grip, hand, 0.019);
          rod(v(s * 0.26, 0.08, -0.386), v(0, 0.086, 0));
        }
      } else if (id === "M993" || id === "M913") {
        const lateral = id === "M993",
          theta = lateral ? 0.163 + 1.23 * p : 0.13 + 1.73 * p;
        elbow = a
          .clone()
          .add(
            lateral
              ? v(s * 0.317 * sin(theta), -0.317 * cos(theta), 0.035)
              : v(s * 0.309 * cos(theta), -0.058, 0.309 * sin(theta)),
          );
        hand = elbow
          .clone()
          .add(lateral ? v(0, 0.042, 0.32) : v(0, 0.306, 0.113));
        const rest = elbow
          .clone()
          .add(
            lateral
              ? v(s * 0.069 * cos(theta), -0.069 * sin(theta), 0)
              : v(-s * 0.076 * sin(theta), 0, 0.076 * cos(theta)),
          );
        box(
          rest,
          0.099,
          lateral ? 0.105 : 0.246,
          0.141,
          pad,
          0,
          lateral ? 0 : s * theta,
        );
        pivotArm(v(s * 0.242, 1.076, -0.286), rest, v(0, 0.348, 0));
        rod(rest, hand, 0.021);
      } else if (curls || scott || (ercolina && !rehab) || jungle) {
        const theta = scott
          ? 0.82 + 1.65 * p
          : curls
            ? 0.55 + 1.88 * (id === "M945" ? 1 - p : p)
            : jungle
              ? 1.67 - 1.42 * p
              : 0.22 + 2.09 * p;
        elbow = a
          .clone()
          .add(
            scott
              ? v(0, -0.216, 0.234)
              : curls
                ? v(s * 0.065, -0.27, 0.166)
                : v(0, -0.317, 0.033),
          );
        hand = elbow.clone().add(v(0, -0.326 * cos(theta), 0.326 * sin(theta)));
        if (curls) {
          const pivot = elbow.clone().add(v(s * 0.142));
          box(
            elbow.clone().add(v(0, -0.024, -0.114)),
            0.193,
            0.172,
            0.079,
            pad,
            -0.42,
          );
          rod(v(s * 0.178, 0.094, 0), v(0, 0.094, 0), 0.032);
          rod(pivot, elbow.clone().add(v(0, -0.068, -0.114)), 0.021);
          pivotArm(
            pivot,
            hand.clone().add(v(s * 0.111)),
            v(s * 0.178, 0.094, 0),
          );
        }
      } else if (traction || lat || chin) {
        pole = v(s * 0.54, -1, -0.422);
        if (traction) {
          // M949 faces the lever pivots. M971 has them behind the backrest.
          const inward = id === "M949";
          const pivot = v(s * 0.45, 1.35, inward ? 0.786 : -0.43);
          const angle = 0.52 - 1.024 * p;
          const tip = pivot
            .clone()
            .add(
              v(0, 0.64 * sin(angle), (inward ? -1 : 1) * 0.64 * cos(angle)),
            );
          hand = v(s * (0.25 + 0.146 * p), tip.y, tip.z);
          pivotArm(pivot, tip, v(0, 0.147, 0));
          rod(tip, hand, 0.018);
        } else
          hand = chin
            ? v(s * 0.274, 2.3, 0.162)
            : v(s * 0.361, 1.648 - 0.6 * p, 0.205);
      } else if (back || id === "M946" || pulley || rehab) {
        if (id === "M946") {
          hand = upperBackLever(s, p).hand;
          pole = v(s, -0.26, -0.52);
        } else if (id === "M980") {
          const angle = 0.33 - 0.566 * p;
          const pivot = v(s * 0.352, 0.148, 0.36);
          const tip = pivot
            .clone()
            .add(v(0, 0.765 * cos(angle), 0.765 * sin(angle)));
          hand = tip.clone().add(v(-s * 0.107, 0, 0));
          pivotArm(pivot, tip, v(0, 0.109, 0));
          rod(tip, hand);
        } else if (rehab && s === -1) {
          hand = a.clone().add(v(-0.067, -0.624, 0.074));
        } else {
          hand = a
            .clone()
            .add(
              v(pulley ? -s * 0.11 : 0, -0.161 - 0.04 * p, 0.604 - 0.411 * p),
            );
          if (rehab) cable(v(0, 1, 0.72), hand);
        }
      } else if (cross) {
        const theta = 0.32 + 1.34 * p;
        hand = a
          .clone()
          .add(
            v(s * 0.577 * cos(theta), -0.067 - 0.23 * p, 0.539 * sin(theta)),
          );
        cable(v(s * 1.37, 2.253, -0.48), hand);
      } else if (squat) {
        hand = v(s * 0.37, hip.y + 0.48, -0.07);
      } else if (hipSide || glute) {
        hand = v(s * 0.347, 1.23, glute ? 0.533 : 0.402);
        rod(v(s * 0.347, 0.084, 0.29), hand);
        rod(v(s * 0.347, 0.084, 0.29), v(0, 0.104, 0));
      } else if (twist || crunch) {
        hand = at(s * 0.24, 0.447, 0.174);
        const yoke = at(s * 0.244, 0.595, -0.027);
        rod(at(0, 0.405, -0.18), yoke, 0.032);
        rod(yoke, hand, 0.046, black);
      } else if (prone || curlBench || lumbar) {
        hand = at(-s * 0.105, 0.359, 0.147);
        pole = local(s * 0.49, -1, 0.215);
      } else {
        span(hand, v(0, 0, 0.116), 0.021, black);
        rod(v(s * 0.198, 0.38, 0), hand);
      }
      if (!elbow) elbow = joint(a, hand, pole, chin ? 0.329 : 0.325);
      const verticalGrip = back || cross || radiant || id === "M913" || rehab;
      const thumb = verticalGrip
        ? up
        : calf || spread
          ? v(0, 0, 1)
          : v(curls || scott || id === "M928" ? s : -s);
      const hinge =
        curls || scott || jungle || id === "M928"
          ? v(1)
          : id === "M993" || id === "M913"
            ? hand.clone().sub(elbow).cross(elbow.clone().sub(a)).normalize()
            : undefined;
      athlete.arm(s, a, elbow, hand, thumb, pole, hinge);
      include(elbow, 0.08);
      include(hand, 0.071);
      if (
        id !== "M946" &&
        !rack &&
        !dumbbells &&
        !scott &&
        !chin &&
        !squat &&
        !prone &&
        !curlBench &&
        !lumbar &&
        !spread &&
        !calf &&
        (!rehab || s === 1)
      ) {
        const axis = verticalGrip ? v(0, 1, 0) : v(1);
        span(hand, axis.clone().multiplyScalar(0.094), 0.02, black);
        for (const end of [-1, 1]) {
          const cap = hand.clone().addScaledVector(axis, end * 0.087);
          span(cap, axis.clone().multiplyScalar(0.005), 0.021, gold);
          span(
            cap.addScaledVector(axis, end * 0.009),
            axis.clone().multiplyScalar(0.004),
            0.021,
            trim,
          );
        }
      }
      hands.push(hand);
    }
    const mid = hands[0].clone().lerp(hands[1], 0.5);
    if (rack || scott)
      freeWeight(mid, scott ? 0.435 : 0.897, scott ? 0.094 : 0.147);
    if (lat || jungle || id === "M928" || pulley) {
      span(mid, v(lat ? 0.48 : pulley ? 0.124 : 0.277), 0.019, steel);
      cable(
        mid,
        lat
          ? v(0, 2.066, 0.205)
          : jungle
            ? v(0, 2.28, 0.6)
            : pulley
              ? v(0, 0.46, 1)
              : v(0, 0.15, 0.72),
      );
    }
  }

  // Fit the whole range once per viewing angle, so the camera never follows the rep.
  for (const p of [0, 0.5, 1]) {
    pose(p, p * Math.PI);
    for (const mesh of parts) bounds.push(new T.Box3().setFromObject(mesh));
  }
  measure = false;
  const frame = fitCamera(bounds);
  return (
    time: number,
    angle: number,
    elevation: number,
    figure: boolean,
    aspect: number,
  ) => {
    const phase = (time % 1) * Math.PI * 2;
    pose((1 - cos(phase)) * 0.5, phase);
    athlete.mesh.visible = figure;
    room(angle, elevation, aspect, false, figure);
    return frame(angle, elevation, aspect);
  };
}
