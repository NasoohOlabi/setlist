import { selectionScene } from "./SelectionScene.ts";
import React, { useEffect, useRef, useState } from "react";
import { Text, View, Pressable, Image, PanResponder } from "react-native";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import * as T from "three";
import { Button, s } from "./ui";
import { photos } from "./photos.ts";
import { cableIds, selectionModels, type GuideId } from "./guides.ts";

const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const up = vec(0, 1, 0);
export const modeled: GuideId[] = [
  ...cableIds,
  "lat",
  "row",
  "extension",
  "legCurl",
];
// All distances in metres. Solve for a bent elbow between two fixed-length bones.
function elbow(shoulder: T.Vector3, hand: T.Vector3, pole: T.Vector3) {
  const axis = hand.clone().sub(shoulder);
  const distance = axis.length();
  axis.normalize();
  const bend = pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  return shoulder
    .clone()
    .lerp(hand, 0.5)
    .addScaledVector(
      bend,
      Math.sqrt(Math.max(0, 0.325 ** 2 - (distance / 2) ** 2)),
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
  const scene = new T.Scene();
  if (selectionModels[id]) {
    const pose = selectionScene(scene, id === "legCurl");
    return {
      draw(t: number, angle: number, elevation: number, figure: boolean) {
        renderer.render(
          scene,
          pose(
            t,
            angle,
            elevation,
            figure,
            gl.drawingBufferWidth / gl.drawingBufferHeight,
          ),
        );
        gl.endFrameEXP();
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
  scene.background = new T.Color(0xeef3fa);
  const camera = new T.PerspectiveCamera(36, w / h, 0.05, 30);
  scene.add(new T.HemisphereLight(0xffffff, 0x98aaca, 2));
  const sun = new T.DirectionalLight(0xfff8ec, 2.4);
  sun.position.set(3, 5, 4);
  scene.add(sun);
  const materials = new Map<number, T.MeshStandardMaterial>();
  const dark = 0x243249,
    steel = 0x73869b,
    shirt = 0x2053bc,
    skin = 0xc08460,
    yellow = 0xffbb27;
  const box = new T.BoxGeometry(),
    sphere = new T.SphereGeometry(1, 18, 14),
    rod = new T.CylinderGeometry(1, 1, 1, 14);
  function mesh(geo: T.BufferGeometry, color: number) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({ color, roughness: 0.7 }),
      );
    const m = new T.Mesh(geo, materials.get(color));
    scene.add(m);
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
  function link(radius: number, color: number) {
    const m = mesh(rod, color);
    m.visible = false;
    return (a: T.Vector3, b: T.Vector3) => {
      m.visible = true;
      const dir = b.clone().sub(a);
      m.position.copy(a).lerp(b, 0.5);
      m.scale.set(radius, dir.length(), radius);
      m.quaternion.setFromUnitVectors(up, dir.normalize());
    };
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
  block(0, -0.055, 0, 3.8, 0.1, 3.7, 0xd7e2ee);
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
    cable: link(0.009, dark),
    grip: link(0.016, yellow),
  }));
  const bar = link(0.017, dark),
    cable = link(0.009, dark);
  const rope = [
    "facePull",
    "hammer",
    "ropePushdown",
    "overhead",
    "crunch",
    "row",
  ].includes(id);
  const lateral = id === "lateral";

  function draw(t: number, angle: number) {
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
    camera.position.set(4.15 * Math.sin(angle), 1.56, 4.15 * Math.cos(angle));
    camera.lookAt(0, 1.08, 0);
    renderer.render(scene, camera);
    gl.endFrameEXP();
  }
  return {
    draw,
    dispose() {
      box.dispose();
      sphere.dispose();
      rod.dispose();
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
export function Motion({ id }: { id: GuideId }) {
  const selection = !!selectionModels[id];
  const [figure, setFigure] = useState(true);
  const visible = useRef(true),
    elevation = useRef(0.135),
    dirty = useRef(true);
  const dispose = useRef(() => {}),
    angle = useRef(selection ? 1.02 : 1.09),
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
  if (selection) {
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
            <Image
              source={photos[id][0]}
              style={{ height: 180, width: "100%" }}
              resizeMode="contain"
            />
            <Text style={s.white}>3D unavailable. See the guide below.</Text>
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
                angle.current = 1.02;
                elevation.current = 0.135;
                dirty.current = true;
              })}
            </View>
          </>
        )}
      </View>
    );
  }
  if (error)
    return (
      <Text style={s.sub}>
        3D unavailable on this device. Use the photos or video instead.
      </Text>
    );
  return (
    <View style={{ gap: 8 }}>
      <GLView
        style={{ height: 250, borderRadius: 16 }}
        onContextCreate={start}
        msaaSamples={0}
      />
      <View style={s.row}>
        <Button
          label={playing ? "Pause" : "Play"}
          onPress={() => {
            paused.current = playing;
            play(!playing);
          }}
        />
        <Button
          label="Rotate view"
          onPress={() => {
            angle.current += Math.PI / 4;
          }}
        />
      </View>
      <Text style={s.sub}>
        Illustration only. Check the real setup in the video.
      </Text>
    </View>
  );
}
