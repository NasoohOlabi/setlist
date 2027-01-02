import React, { useEffect, useRef, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { VideoView, useVideoPlayer } from "expo-video";
import { demoClip } from "./demoClips.ts";
import * as T from "three";
import { Button, Pressable, Segments, useReducedMotion, s, color, size, space } from "./ui";
import { type Grip } from "./ChestPress.ts";
import {
  createExerciseScene,
  defaultAngle,
  exerciseCamera,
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
  // Expo GL accepts alignment and vertical flip. Our raw RGBA textures
  // already have their final color space and unpremultiplied alpha.
  const pixelStore = gl.pixelStorei.bind(gl);
  gl.pixelStorei = (parameter, value) => {
    if (
      parameter !== gl.UNPACK_COLORSPACE_CONVERSION_WEBGL &&
      parameter !== gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL
    )
      pixelStore(parameter, value);
  };
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  return createExerciseScene(id, w / h, renderer, () => gl.endFrameEXP());
}
const tool = (
  label: string,
  press: () => void,
  highlight = false,
  selected?: boolean,
  fill = false,
) => (
  <Button
    compact
    fill={fill}
    label={label}
    onPress={press}
    selected={selected}
    tone={selected ? "focus" : "live"}
    highlight={!selected && highlight}
  />
);

function GripControls({
  grip,
  choose,
  children,
}: {
  grip: Grip;
  choose: (grip: Grip) => void;
  children?: React.ReactNode;
}) {
  return (
    <View style={{ gap: space.xs, paddingHorizontal: space.xs, paddingTop: space.xs }}>
      <View style={[s.row, { gap: space.xs }]}>
        <View style={{ flex: 1 }}>
          <Segments
            live
            options={["Horizontal", "Vertical"]}
            index={grip === "horizontal" ? 0 : 1}
            select={(i) => choose(i === 0 ? "horizontal" : "vertical")}
          />
        </View>
        {children}
      </View>
      <Text
        style={{
          color: color.liveMuted,
          textAlign: "center",
          fontSize: size.micro,
        }}
      >
        {grip === "horizontal"
          ? "Upper bars \u00b7 Palms down"
          : "Lower handles \u00b7 Palms facing each other"}
      </Text>
    </View>
  );
}

function Clip({
  source,
  compact,
  playing,
  slow,
  onError,
}: {
  source: number;
  compact: boolean;
  playing: boolean;
  slow: boolean;
  onError: () => void;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready || !playing) return;
    // Some Android decoders report success but never deliver a frame.
    const timeout = setTimeout(onError, 3000);
    return () => clearTimeout(timeout);
  }, [ready, playing, onError]);
  // Attach the Android output surface before preparing the local video.
  // Starting the decoder during render can send the first frame to a stale surface.
  const attached = useRef(false);
  const player = useVideoPlayer(null, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = "mixWithOthers";
    p.keepScreenOnWhilePlaying = false;
  });
  useEffect(() => {
    const subscription = player.addListener("statusChange", ({ status }) => {
      if (status === "error") onError();
    });
    if (player.status === "error") onError();
    return () => subscription.remove();
  }, [player, onError]);
  useEffect(() => {
    player.playbackRate = slow ? 0.5 : 1;
    if (playing) player.play();
    else player.pause();
  }, [player, playing, slow]);
  return (
    <View
      style={[
        { width: "100%", backgroundColor: color.live, overflow: "hidden" },
        compact ? { height: 164 } : { aspectRatio: 16 / 9 },
      ]}
    >
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        surfaceType="surfaceView"
        useExoShutter
        onLayout={({ nativeEvent: { layout } }) => {
          if (attached.current || !layout.width || !layout.height) return;
          attached.current = true;
          void player.replaceAsync(source).catch(onError);
        }}
        onFirstFrameRender={() => setReady(true)}
        nativeControls={false}
        contentFit="contain"
      />
    </View>
  );
}

export function Motion({
  id,
  compact = false,
  hidden = false,
}: {
  id: MotionId;
  compact?: boolean;
  hidden?: boolean;
}) {
  const chest = id === "M970" || id === "chest";
  const [grip, selectGrip] = useState<Grip>("horizontal");
  const [interactive, setInteractive] = useState(false);
  const [controls, setControls] = useState(!compact);
  const lastTap = useRef(0);
  const reduced = useReducedMotion();
  const [manual, play] = useState<boolean>();
  const playing = manual ?? !reduced;
  useEffect(() => {
    if (reduced) play(undefined);
  }, [reduced]);
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  const onError = React.useCallback(() => setFailed(true), []);
  // A zero-height Android surface can lose its decoder output after keyboard dismissal.
  // Remount the surface while retaining grip, playback and view preferences here.
  if (hidden) return null;
  const source = demoClip(id, grip);
  if (interactive || failed || source == null)
    return (
      <Interactive
        compact={compact}
        id={id}
        grip={grip}
        selectGrip={selectGrip}
        playing={playing}
        play={play}
        back={
          source != null && !failed ? () => setInteractive(false) : undefined
        }
      />
    );
  const showControls = !compact || controls;
  const toggleControls = () => setControls((open) => !open);
  const onVideoPress = () => {
    if (!compact) return;
    const now = Date.now();
    if (now - lastTap.current <= 350) {
      lastTap.current = 0;
      toggleControls();
    } else {
      lastTap.current = now;
    }
  };
  return (
    <View style={s.media}>
      <View>
        <Clip
          key={grip}
          source={source}
          compact={compact}
          playing={playing}
          slow={slow}
          onError={onError}
        />
        {compact && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exercise demonstration"
            accessibilityHint="Double-tap or hold for video controls"
            accessibilityState={{ expanded: showControls }}
            delayLongPress={350}
            onPress={onVideoPress}
            onLongPress={toggleControls}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>
      {showControls && (
        <>
          {chest && <GripControls grip={grip} choose={selectGrip} />}
          <View
            style={[
              s.row,
              {
                gap: space.xs,
                padding: space.xs,
              },
            ]}
          >
            <View style={{ flexGrow: 1 }}>
              {tool(playing ? "Pause" : "Play", () => play(!playing))}
            </View>
            <View style={{ flexGrow: 1 }}>
              {tool("Half speed", () => setSlow(!slow), false, slow)}
            </View>
            <View style={{ flexGrow: 1.3 }}>
              {tool("Interactive 3D", () => setInteractive(true), true)}
            </View>
          </View>
        </>
      )}
    </View>
  );
}

function Interactive({
  compact,
  id,
  grip,
  selectGrip,
  playing,
  play,
  back,
}: {
  compact: boolean;
  id: MotionId;
  grip: Grip;
  selectGrip: (grip: Grip) => void;
  playing: boolean;
  play: (playing: boolean) => void;
  back?: () => void;
}) {
  const initialAngle = defaultAngle(id);
  const chest = id === "M970" || id === "chest";
  const [detail, setDetail] = useState(false);
  const view = useRef({ grip, detail });
  const glide = useRef(true);
  const [figure, setFigure] = useState(true);
  const visible = useRef(true),
    elevation = useRef(0.135),
    dirty = useRef(true);
  const dispose = useRef(() => {}),
    angle = useRef(initialAngle),
    paused = useRef(!playing);
  const [error, fail] = useState(false);
  const [ready, setReady] = useState(false);
  const drag = useRef({ x: 0, y: 0, angle: 0, elevation: 0, active: false });
  const redraw = useRef(() => {});
  const mounted = useRef(true);
  useEffect(() => {
    paused.current = !playing;
    if (playing) redraw.current();
  }, [playing]);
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
      const schedule = () => {
        if (!frame) frame = requestAnimationFrame(loop);
      };
      redraw.current = schedule;
      function loop(ms: number) {
        frame = 0;
        if (!paused.current)
          t += Math.min(ms - last, 80) / (id === "walk" ? 1250 : 4000);
        last = ms;
        try {
          if (dirty.current || !paused.current || rendered !== angle.current) {
            dirty.current = false;
            if (glide.current) {
              const camera = exerciseCamera(id, t, view.current.detail);
              angle.current = camera.angle;
              elevation.current = camera.elevation;
            }
            demo.draw(
              t,
              angle.current,
              elevation.current,
              visible.current,
              view.current.grip,
              view.current.detail,
            );
            if (Number.isNaN(rendered)) setReady(true);
            rendered = angle.current;
          }
        } catch (err) {
          console.warn("Exercise animation", String(err));
          fail(true);
          return;
        }
        if (!paused.current) schedule();
      }
      schedule();
      dispose.current = () => {
        redraw.current = () => {};
        cancelAnimationFrame(frame);
        demo.dispose();
      };
    } catch (err) {
      console.warn("Exercise animation", String(err));
      fail(true);
    }
  }
  return (
    <View style={s.media}>
      {error ? (
        <View style={{ padding: space.md }}>
          <Text style={s.white}>
            3D unavailable. Open the guide for written instructions.
          </Text>
        </View>
      ) : (
        <>
          <View>
            <GLView
              style={{ height: compact ? (chest ? 210 : 186) : chest ? 280 : 250 }}
              onContextCreate={start}
              msaaSamples={0}
            />
            {!ready && (
              <View
                style={[
                  StyleSheet.absoluteFill,
                  { alignItems: "center", justifyContent: "center" },
                ]}
              >
                <Text style={s.white}>Loading 3D view…</Text>
              </View>
            )}
            <View
              style={StyleSheet.absoluteFill}
              onTouchStart={({ nativeEvent: e }) => {
                drag.current = {
                  x: e.pageX,
                  y: e.pageY,
                  angle: angle.current,
                  elevation: elevation.current,
                  active: false,
                };
              }}
              onTouchMove={({ nativeEvent: e }) => {
                const start = drag.current;
                const dx = e.pageX - start.x,
                  dy = e.pageY - start.y;
                // Leave vertical swipes to the enclosing workout scroll view.
                if (!start.active && Math.abs(dx) <= Math.max(5, Math.abs(dy)))
                  return;
                start.active = true;
                glide.current = false;
                angle.current = start.angle - dx * 0.013;
                elevation.current = Math.min(
                  0.86,
                  Math.max(0.03, start.elevation + dy * 0.007),
                );
                dirty.current = true;
                redraw.current();
              }}
            />
          </View>
          {chest && (
            <GripControls
              grip={grip}
              choose={(value) => {
                view.current.grip = value;
                selectGrip(value);
                dirty.current = true;
                redraw.current();
              }}
            >
              {tool(detail ? "Full view" : "Close-up", () => {
                view.current.detail = !detail;
                setDetail(!detail);
                dirty.current = true;
                redraw.current();
              })}
            </GripControls>
          )}
          {!compact && (
            <>
              <Text
                style={{
                  fontSize: size.micro,
                  textAlign: "center",
                  color: color.liveMuted,
                  paddingTop: space.xs,
                }}
              >
                Drag to rotate
              </Text>
              <View
                style={[
                  s.row,
                  { gap: space.xs, padding: space.xs },
                ]}
              >
                {tool(playing ? "Pause" : "Play", () => play(!playing), false, undefined, true)}
                {tool(
                  figure ? "Hide figure" : "Show figure",
                  () => {
                    visible.current = !figure;
                    setFigure(!figure);
                    dirty.current = true;
                    redraw.current();
                  },
                  true,
                  undefined,
                  true,
                )}
                {tool(
                  "Reset view",
                  () => {
                    glide.current = true;
                    view.current.detail = false;
                    setDetail(false);
                    angle.current = initialAngle;
                    elevation.current = 0.135;
                    dirty.current = true;
                    redraw.current();
                  },
                  false,
                  undefined,
                  true,
                )}
              </View>
            </>
          )}
        </>
      )}
      {(compact || back) && (
        <View style={[s.row, { gap: space.xs, padding: space.xs }]}>
          {compact && tool(playing ? "Pause" : "Play", () => play(!playing), false, undefined, true)}
          {back && tool("Back to video", back, true, undefined, true)}
        </View>
      )}
    </View>
  );
}
