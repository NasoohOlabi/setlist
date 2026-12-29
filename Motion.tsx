import React, { useEffect, useRef, useState } from "react";
import { Text, View, Pressable, PanResponder } from "react-native";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import * as T from "three";
import { s } from "./ui";
import {
  createExerciseScene,
  defaultAngle,
  type MotionId,
} from "./ExerciseScene.ts";
export { createExerciseScene } from "./ExerciseScene.ts";

function createDemo(gl: ExpoWebGLRenderingContext, id: MotionId) {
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
export function Motion({ id, guided = false }: { id: MotionId; guided?: boolean }) {
  const orbit = useRef(guided);
  const initialAngle = defaultAngle(id);
  const [figure, setFigure] = useState(true);
  const visible = useRef(true),
    elevation = useRef(0.135),
    redraw = useRef(() => {});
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
        orbit.current = false;
        x = angle.current;
        y = elevation.current;
      },
      onPanResponderMove: (_, g) => {
        angle.current = x - g.dx * 0.013;
        elevation.current = Math.min(0.86, Math.max(0.03, y + g.dy * 0.007));
        redraw.current();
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
      let frame: number | undefined;
      let last: number | undefined;
      let t = 0;
      let dirty = true;
      function scheduleFrame() {
        frame ??= requestAnimationFrame(loop);
      }
      // While paused, coalesce view changes into a single frame on demand.
      redraw.current = () => {
        dirty = true;
        scheduleFrame();
      };
      function loop(ms: number) {
        frame = undefined;
        if (paused.current) {
          last = undefined;
          if (!dirty) return;
        } else {
          if (last !== undefined) t += Math.min(ms - last, 80) / 4000;
          last = ms;
        }
        try {
          dirty = false;
          // One slow camera sweep over two reps. Dragging takes over at the current angle.
          if (orbit.current) {
            const sweep = Math.sin(Math.PI * t);
            angle.current = initialAngle + (id === "M913" ? 0.32 : 0.45) * sweep;
            elevation.current = 0.135 + (id === "M913" ? 0.32 : 0.08) * sweep ** 2;
          }
          demo.draw(t, angle.current, elevation.current, visible.current);
        } catch (err) {
          redraw.current = () => {};
          console.warn("Exercise animation", String(err));
          fail(true);
          return;
        }
        if (!paused.current) scheduleFrame();
      }
      scheduleFrame();
      dispose.current = () => {
        redraw.current = () => {};
        if (frame !== undefined) cancelAnimationFrame(frame);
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
        <Text style={s.white}>
          3D unavailable. Open the guide for written instructions.
        </Text>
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
              if (!paused.current) redraw.current();
              play(!playing);
            })}
            {tool(
              figure ? "Hide figure" : "Show figure",
              () => {
                visible.current = !figure;
                setFigure(!figure);
                redraw.current();
              },
              true,
            )}
            {tool("Reset view", () => {
              orbit.current = guided && !paused.current;
              angle.current = initialAngle;
              elevation.current = 0.135;
              redraw.current();
            })}
          </View>
        </>
      )}
    </View>
  );
}
