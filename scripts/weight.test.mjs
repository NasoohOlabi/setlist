import { decodeCoach } from "./coach-wire.mjs";
import { gunzipSync } from "node:zlib";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import ts from "typescript";
import React from "react";
import { create, act } from "react-test-renderer";
import assert from "node:assert/strict";
import test from "node:test";
import { subscribeClock } from "../pace.ts";
import { summary, entry, backup } from "../training.ts";

// Render the real screens and input handlers. Replace only native boundaries.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const mocks = {
  "react-native-paper": `export const Tooltip="Tooltip", Portal="Portal", Dialog=Object.assign(()=>null,{Title:"Title",Content:"Content",Actions:"Actions"}),
    MD3LightTheme={colors:{}}, PaperProvider="PaperProvider",
    Button="Pressable", TouchableRipple="Pressable", TextInput="TextInput";`,
  "expo-audio": "export const useAudioPlayer=()=>({}), useAudioPlayerStatus=()=>({})",
  "expo-network": "export const useNetworkState=()=>({isConnected:globalThis.testConnected})",
  "expo-speech-recognition": `export const events={}, useSpeechRecognitionEvent=(name,fn)=>events[name]=fn;
    export const ExpoSpeechRecognitionModule={
      isRecognitionAvailable:()=>true,requestPermissionsAsync:async()=>({granted:true}),
      supportsRecording:()=>true,start(options){this.options=options},abort(){},stop(){events.end()}
    }`,
  "expo-image-picker": "export const launchCameraAsync=null, launchImageLibraryAsync=null, requestCameraPermissionsAsync=null",
  "expo-image-manipulator": "export const ImageManipulator={}, SaveFormat={}",
  "expo-video": `export const VideoView = "VideoView";
    export function useVideoPlayer(source, setup) {
      const player = {
        source, async replaceAsync(next) { this.source = next }, play() { this.playing = true }, pause() { this.playing = false },
        addListener(_, listener) {
          this.statusChange = listener;
          return { remove() { player.statusChange = null } };
        }
      };
      setup(player);
      return player;
    }`,
  "expo-gl": "export const GLView='GLView'",
  "react-native": `const backListeners = [];
  export const BackHandler = {
    addEventListener(name, fn) {
      if (name !== "hardwareBackPress") return { remove() {} };
      backListeners.push(fn);
      return {
        remove() {
          const idx = backListeners.lastIndexOf(fn);
          if (idx >= 0) backListeners.splice(idx, 1);
        },
      };
    },
    press() {
      for (let i = backListeners.length - 1; i >= 0; i--)
        if (backListeners[i]()) return true;
      return false;
    },
  };
  export const useWindowDimensions=()=>({width:411,fontScale:1}), AccessibilityInfo={
    announceForAccessibility(){},
    isReduceMotionEnabled:async()=>true,
    addEventListener(name,fn){this.changed=fn; return {remove(){}}}
  }, Image="Image", Linking={}, Keyboard={addListener:()=>({remove(){}})}, PanResponder={create:()=>({panHandlers:{}})}, View="View", Text="Text", TextInput="TextInput", ScrollView="ScrollView", Modal="Modal", KeyboardAvoidingView="KeyboardAvoidingView", StatusBar="StatusBar", Switch="Switch", Vibration={}, Pressable="Pressable",
    DeviceEventEmitter={}, NativeModules={FloatingTimer:{
      sync(value){ globalThis.overlaySchedule = value },
      async allowed(){ return false },
      async request(){ globalThis.overlayRequests++; return true }
    }, MotionRecorder:{
      async start(meta){ (globalThis.motionStarts ??= []).push(JSON.parse(meta)); globalThis.motionRecording = true; return { id: "s1", sensors: ["accelerometer", "gyroscope"] }; },
      mark(ev){ (globalThis.motionMarks ??= []).push(JSON.parse(ev)); },
      async stop(){ globalThis.motionStops = (globalThis.motionStops || 0) + 1; globalThis.motionRecording = false; },
      async status(){ const starts = globalThis.motionStarts || [], marks = globalThis.motionMarks || []; return { recording: !!globalThis.motionRecording, sessionId: globalThis.motionRecording ? "s1" : null, samples: 40, events: marks.length, sessions: starts.length, totalBytes: starts.length * 2048, sensors: ["accelerometer", "gyroscope"] }; },
      async exportAll(){ return (globalThis.motionStarts || []).length ? "file:///cache/Setlist-motion.jsonl" : null; },
      async clear(){ globalThis.motionStarts = []; globalThis.motionMarks = []; globalThis.motionRecording = false; }
    }}, AppState={addEventListener:()=>({remove(){}})};
    export const Animated={View:"Animated.View", Value:class { interpolate(config){return config} },
      timing(){return {start(){},stop(){}}}, loop(){return {start(){},stop(){}}}}, Easing={linear:x=>x};
    export const FlatList="FlatList", StyleSheet={create:s=>s}, Alert={alert(){}};`,
  "expo-sqlite": `import {DatabaseSync} from "node:sqlite";
    export const db=new DatabaseSync(":memory:");
    export function openDatabaseSync(){
      return {
        execSync:sql=>db.exec(sql),
        runSync:(sql,...args)=>db.prepare(sql).run(...args),
        getFirstSync:(sql,...args)=>db.prepare(sql).get(...args),
        getAllSync:sql=>db.prepare(sql).all(),
        withTransactionSync(fn){
          db.exec("BEGIN");
          try{fn();db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}
        }
      };
    }`,
  "expo-crypto": `import {createHash} from "node:crypto";
    export {randomUUID} from "node:crypto";
    export const CryptoDigestAlgorithm={SHA256:"sha256"};
    export async function digestStringAsync(algo, text) {return createHash(algo).update(text).digest("hex")}`,
  "expo-document-picker": "export function getDocumentAsync(){}",
  "expo-sharing": "export function shareAsync(){}",
  "expo-file-system": `export const Paths={cache:{}};
    export class File {
      constructor(_,name){this.uri=name;this.exists=name==="chat-abc.jpg"||name==="chat-abc.wav"}
      async base64(){return "YQ=="}
    }`,
  "./alerts":
    `export function syncAlert() {}
    export function openAlertSettings(){ globalThis.openedSettings = (globalThis.openedSettings || 0) + 1; return Promise.resolve(); }
    export async function checkAlertPermissions(){
      const p = globalThis.testAlertPermissions;
      return { notifications: p?.notifications ?? true, canAskNotifications: true, exactAlarms: p?.exactAlarms ?? true };
    }
    export async function requestNotificationPermission(){
      globalThis.notificationRequests = (globalThis.notificationRequests || 0) + 1;
      if (globalThis.testAlertPermissions) globalThis.testAlertPermissions.notifications = true;
      return true;
    }
    export async function enablePreciseTiming(){
      globalThis.exactAlarmRequests = (globalThis.exactAlarmRequests || 0) + 1;
      if (globalThis.testAlertPermissions) globalThis.testAlertPermissions.exactAlarms = true;
      return true;
    }`,
  "./sign-in":
    "export function useSignedIn(){return !!globalThis.coachSignedIn} export function signIn(){}",
  "expo-secure-store": "export async function deleteItemAsync(){}",
  "react-native-safe-area-context":
    'export const SafeAreaProvider="SafeAreaProvider", SafeAreaView="SafeAreaView"',
  "@expo/vector-icons/Ionicons": "export default function Icon(){return null}",
};
const hooks = registerHooks({
  resolve(name, ctx, next) {
    if (name === "./ui") name = "./ui/index.tsx";
    if (name === "three" && ctx.parentURL?.endsWith("/Motion.tsx"))
      return {
        shortCircuit: true,
        url: "data:text/javascript,export class WebGLRenderer { shadowMap={}; render(){} dispose(){} }",
      };
    if (Object.hasOwn(mocks, name))
      return {
        shortCircuit: true,
        url: "data:text/javascript," + encodeURIComponent(mocks[name]),
      };
    if (["./coachContext", "./training", "./store", "./kestrel"].includes(name)) name += ".ts";
    if (
      [
        "./FloatingTimer",
        "./MotionTelemetry",
        "./Permissions",
        "./CoachChat",
        "./CoachMedia",
        "./Workout",
        "./TrainPage",
        "./PlanEditor",
        "./Tracker",
        "./Editor",
        "./SetClock",
        "./LoadControl",
        "./Guide",
        "./Focus",
        "./Motion",
        "./Log",
      ].includes(name)
    )
      name += ".tsx";
    return next(name, ctx);
  },
  load(url, ctx, next) {
    if (url.endsWith("/demoClips.ts") || url.endsWith("/cardImages.ts")) {
      // Metro's asset registry is native. Use the actual path as the test ID.
      return {
        shortCircuit: true,
        format: "module",
        source: ts.transpileModule(
          readFileSync(new URL(url), "utf8").replace(/require\((".*?\.(?:mp4|jpg)")\)/g, "$1"),
          { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
        ).outputText,
      };
    }
    if (!url.endsWith(".tsx")) return next(url, ctx);
    return {
      shortCircuit: true,
      format: "module",
      source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
        },
      }).outputText,
    };
  },
});
const { default: App } = await import("../App.tsx");
const { useFloatingTimer } = await import("../FloatingTimer.tsx");
const { Tracker, clearTracker } = await import("../Tracker.tsx");
const { Workout } = await import("../Workout.tsx");
const { Editor } = await import("../Editor.tsx");
const { Button, OneUIProvider, ReorderList } = await import("../ui/index.tsx");
const { PlanCard, DeliveryStatus } = await import("../CoachChat.tsx");
const { durableState } = await import("../runtime.ts");
const { coachExport } = await import("../coachExport.ts");
const { Alert, AccessibilityInfo, BackHandler } = await import("react-native");
const { read, write, list, saveWorkout } = await import("../store.ts");
const { db } = await import("expo-sqlite");
const { createExerciseScene, Motion } = await import("../Motion.tsx");
const { events, ExpoSpeechRecognitionModule: speech } = await import("expo-speech-recognition");
const { demoClip } = await import("../demoClips.ts");
const { Focus } = await import("../Focus.tsx");
hooks.deregister();
test.beforeEach(() => db.exec("DELETE FROM journal; DELETE FROM settings;"));
test.after(() => db.close());

function mount(t, component, props) {
  let root;
  act(() => {
    root = create(React.createElement(component, props));
  });
  t.after(() => act(() => root.unmount()));
  const button = (label) =>
    root.root.findAllByType(Button).find((b) => b.props.label === label)?.props;
  return {
    button,
    root,
    press(label) {
      const b = button(label);
      assert.ok(b && !b.disabled, "Expected enabled " + label);
      act(() => b.onPress());
    },
    type(label, text) {
      const field = root.root
        .findAllByType("TextInput")
        .find((f) => f.props.accessibilityLabel === label)?.props;
      assert.ok(field?.onChangeText, "Missing live handler for " + label);
      act(() => field.onChangeText(text));
    },
  };
}
function workout(t, step = {}, session = {}) {
  const p = {
    title: "Gym",
    date: null,
    steps: [
      {
        id: "a",
        label: "Press",
        kind: "sets",
        target: 3,
        repsPerSet: 6,
        kg: 25,
        details: "",
        ...step,
      },
    ],
  };
  const v = { current: "a", date: "2026-12-22", done: [], sets: {}, ...session };
  write("chat", [{ role: "assistant", content: "Ready", plan: p, session: v }]);
  const state = () => {
    const [{ plan, session }] = read("chat", []);
    return { p: plan, v: session };
  };
  return {
    ...mount(t, App),
    state,
    log: () => summary(state().p, state().v)[0],
  };
}
function skipDialog(t, ui, label) {
  const alert = t.mock.method(Alert, "alert", () => {});
  const action = ui.root.root.findByProps({ accessibilityLabel: label });
  assert.equal(action.props.accessibilityRole, "button");
  assert.equal(action.parent.props.title, label);
  const before = read("chat");
  act(() => action.props.onPress());
  const [title, message, buttons] = alert.mock.calls[0].arguments;
  assert.equal(title, label);
  assert.equal(buttons[0].style, "cancel");
  assert.deepEqual(read("chat"), before);
  assert.equal(buttons[1].text, label);
  act(() => buttons[1].onPress());
  return message;
}
function assertStartFooter(ui) {
  const page = ui.root.root.findByType("ScrollView");
  const starts = (node) => node.findAllByType(Button).filter((b) => b.props.label === "Start set");
  assert.equal(starts(ui.root.root).length, 1);
  assert.equal(starts(page).length, 0);
}
test("Start set stays outside the workout scroll area and follows the current set", (t) => {
  const ui = workout(t);
  assertStartFooter(ui);
  ui.press("Complete set");
  assert.equal(ui.button("Start set"), undefined);
  assert.equal(ui.state().v.pace.a.history[0].started, undefined);
  ui.press("Skip rest");
  assertStartFooter(ui);
  ui.press("Start set");
  assert.equal(ui.button("Start set"), undefined);
  assert.ok(ui.state().v.pace.a.started);
});
test("skipping remaining sets keeps the logged set and opens review", (t) => {
  const ui = workout(t);
  ui.press("Complete set");
  const message = skipDialog(t, ui, "Skip remaining sets");
  assert.match(message, /logged sets.*review/);
  assert.ok(ui.state().v.review);
  assert.equal(ui.button("Start set"), undefined);
  assert.deepEqual(ui.log().sets, [6]);
});
test("floating timer requires opt-in and stays active between sets", async (t) => {
  globalThis.overlayRequests = 0;
  function Settings() { return useFloatingTimer(); }
  const settings = mount(t, Settings);
  assert.equal(globalThis.overlayRequests, 0);
  assert.equal(globalThis.overlaySchedule, "");
  await act(async () => settings.press("Enable floating timer"));
  assert.equal(globalThis.overlayRequests, 1);
  assert.equal(read("floatingTimer", false), true);
  const w = workout(t);
  w.press("Complete set");
  const first = JSON.parse(globalThis.overlaySchedule);
  assert.equal(first.until, w.state().v.rest);
  assert.equal(first.kind, "Rest");
  w.press("+15s");
  assert.equal(JSON.parse(globalThis.overlaySchedule).until, first.until + 15000);
  w.press("Skip rest");
  assert.equal(JSON.parse(globalThis.overlaySchedule).kind, "Between sets");
  w.press("Start set");
  assert.equal(JSON.parse(globalThis.overlaySchedule).since, w.state().v.pace.a.started);
  settings.press("Disable floating timer");
  assert.equal(read("floatingTimer", true), false);
});
test("Complete set without blur captures the typed weight", (t) => {
  const w = workout(t);
  w.type("Weight (kg)", "42.5");
  w.press("Complete set");
  assert.equal(w.log().kg, 42.5);
});
test("standalone tracker preserves loads across setup edits and rest", (t) => {
  let result;
  const ui = mount(t, Tracker, {
    edit: (data) => {
      result = data;
    },
  });
  ui.press("Setup");
  ui.type("Weight (kg), blank if unknown", "25");
  ui.press("Done");
  ui.press("Complete set");
  ui.press("Setup");
  ui.type("Weight (kg), blank if unknown", "15");
  ui.press("Done");
  assert.equal(ui.button("Start set"), undefined);
  ui.press("End rest");
  assertStartFooter(ui);
  ui.press("Complete set");
  ui.press("Finish early");
  assert.equal(result.kg, null);
  assert.match(result.notes, /25 kg.*15 kg/);
});

test("live sets and rest show the plan while logging actual reps and next load", (t) => {
  const w = workout(t, { restSeconds: 90 });
  const plan = w.state().p;
  const checkCard = (index, fields) => {
    const card = w.root.root.findByType(Focus);
    assert.deepEqual(
      card.findAllByType("TextInput").map((field) => field.props.accessibilityLabel),
      fields,
    );
    assert.ok(card.findAllByType("Text").some(
      (node) => node.children.join("").includes(`Set ${index} of 3 · 6 reps`),
    ));
  };
  assert.equal(w.button("Use suggested 25 kg"), undefined);
  w.type("Reps", "5");
  checkCard(1, ["Weight (kg)", "Reps"]);
  w.press("Complete set");
  checkCard(2, ["Weight (kg)"]);
  const deadline = w.state().v.rest;
  w.press("+15s");
  assert.equal(w.state().v.rest, deadline + 15000);
  tapControl(w, "Increase by 5 kg");
  w.press("Skip rest");
  checkCard(2, ["Weight (kg)", "Reps"]);
  const { p, v } = w.state();
  assert.deepEqual(p, plan);
  assert.deepEqual(v.sets.a, [{ reps: 5, kg: 25 }]);
  assert.equal(v.loads.a, 30);
});

test("rest edits persist through a reload and preserve completed sets", (t) => {
  const w = workout(t);
  w.press("Complete set");
  const deadline = w.state().v.rest;
  for (const text of ["", "3", "32", "32,", "32,5"])
    w.type("Weight (kg)", text);
  const { v } = w.state();
  assert.equal(v.rest, deadline);
  act(() => w.root.unmount());
  const resumed = mount(t, App);
  const [{ plan, session }] = read("chat", []);
  assert.equal(plan.steps[0].kg, 25);
  assert.equal(session.loads.a, 32.5);
  assert.equal(session.sets.a[0].kg, 25);
  resumed.press("Skip rest");
  resumed.press("Complete set");
  resumed.press("Skip rest");
  resumed.type("Weight (kg)", "0");
  resumed.press("Complete set");
  resumed.press("Save to log");

  const data = backup.parse({ version: 1, rows: list() }).rows[0].data;
  assert.equal(data.kg, null);
  assert.deepEqual(data.sets, [6, 6, 6]);
  assert.equal(data.notes, "6 reps @ 25 kg, 6 reps @ 32.5 kg, 6 reps @ 0 kg");
  assert.equal(read("chat", null)[0].archived, true);
});
test("failed journal writes roll back all sets and retain the active session", () => {
  const before = list();
  write("chat", [{ content: "in progress" }]);
  assert.throws(
    () =>
      saveWorkout(
        [
          { kind: "note", date: "2026-12-22", notes: "test" },
          { kind: "strength", sets: [] },
        ],
        [],
      ),
    { name: "ZodError" },
  );
  assert.deepEqual(list(), before);
  assert.equal(read("chat", [])[0].content, "in progress");
});
test("invalid drafts block completion, then recover without changing reps", (t) => {
  const w = workout(t);
  w.type("Reps", "9");
  for (const bad of ["-1", "1.2.3", "kg", "Infinity", "1e3", ".", "0x20"]) {
    w.type("Weight (kg)", bad);
    assert.equal(w.button("Complete set").disabled, true);
    assert.equal(w.state().p.steps[0].kg, 25);
  }
  w.type("Weight (kg)", ".75");
  w.press("Complete set");
  assert.deepEqual(w.log().sets, [9]);
  assert.equal(w.log().kg, 0.75);
});
test("clearing a weight removes the previous load and preserves unknown on reload", (t) => {
  const w = workout(t, { target: 1 });
  w.type("Weight (kg)", "35");
  assert.equal(w.state().v.loads.a, 35);
  w.type("Weight (kg)", "");
  act(() => w.root.unmount());
  const reloaded = mount(t, App);
  reloaded.press("Complete set");
  const { p, v } = w.state();
  assert.equal(summary(p, v)[0].kg, null);
  assert.doesNotMatch(w.log().notes, /(?:25|35) kg/);
});
test("open reps can record fractional assistance and show it on the Coach plan", (t) => {
  const w = workout(t, { assisted: true, kind: "counter", target: null });
  w.type("Assistance (kg)", "12.5");
  w.type("Reps", "7");
  w.press("Complete set");
  const log = entry.parse(w.log());
  assert.equal(log.assisted, true);
  assert.equal(log.kg, 12.5);
  const { root } = mount(t, PlanCard, {
    plan: w.state().p,
    loads: w.state().v.loads,
    reply: "Ready",
  });
  const expand = root.root
    .findAllByType("Pressable")
    .find((x) => x.props.accessibilityLabel?.startsWith("Expand"));
  act(() => expand.props.onPress());
  assert.match(
    root.root
      .findAllByType("Text")
      .map((x) => x.children.join(""))
      .join(" "),
    /12.5 kg assist/,
  );
});
test("legacy tracker loads survive setup, undo, restart and clearing", (t) => {
  write("active", {
    sets: [5],
    kg: "25",
    date: "2026-12-22",
    exercise: "Pull-ups",
    target: "3",
    reps: "6",
    rest: "60",
    until: 0,
    assisted: true,
  });
  const ui = mount(t, Tracker, {});
  ui.press("Setup");
  const label = "Weight (kg), blank if unknown";
  ui.type(label, "-5");
  assert.equal(ui.button("Done").disabled, true);
  ui.type(label, "17,5");
  ui.press("Done");
  ui.press("Complete set");
  assert.deepEqual(read("active").weights, [25, 17.5]);
  ui.press("Undo set");
  assert.deepEqual(read("active").weights, [25]);
  const resumed = mount(t, Tracker, {});
  resumed.press("Complete set");
  assert.deepEqual(read("active").weights, [25, 17.5]);
  clearTracker();
  assert.deepEqual(read("active").weights, []);
  assert.deepEqual(read("active").sets, []);
});
test("log editor rejects negative loads and accepts comma decimals, zero and blank", (t) => {
  const saved = [];
  const initial = {
    date: "2026-12-22",
    kind: "strength",
    exercise: "Squat",
    kg: 30,
    sets: [5, 6],
    notes: "form",
    assisted: false,
  };
  const ui = mount(t, Editor, { initial, done: (v) => saved.push(v) });
  for (const value of ["-1", "32,5", "0", ""]) {
    ui.type("Weight (kg)", value);
    ui.press("Save workout");
  }
  assert.deepEqual(
    saved,
    [32.5, 0, null].map((kg) => ({ ...initial, kg })),
  );
});
test("switching exercises keeps weight and assistance independent", (t) => {
  const step = { kind: "sets", target: 2, repsPerSet: 6, details: "" };
  write("chat", [
    {
      role: "assistant",
      content: "Ready",
      plan: {
        title: "Strength",
        date: null,
        steps: [
          { ...step, id: "a", label: "Press", kg: 30 },
          { ...step, id: "b", label: "Pull-ups", kg: 15, assisted: true },
        ],
      },
      session: { current: "a", sets: {}, done: [], date: "2026-12-22" },
    },
  ]);
  const ui = mount(t, App);
  ui.type("Weight (kg)", "40");
  tapControl(ui, "Go to Pull-ups");
  ui.type("Assistance (kg)", "7.5");
  ui.press("Complete set");
  tapControl(ui, "Go to Press");
  ui.press("Complete set");
  const [{ session, plan }] = read("chat", []);
  assert.deepEqual(
    summary(plan, session).map((x) => [x.exercise, x.kg, x.assisted]),
    [
      ["Press", 40, false],
      ["Pull-ups", 7.5, true],
    ],
  );
});
test("queued messages survive weight changes, set completion and saving", (t) => {
  globalThis.requestAnimationFrame = (fn) => fn();
  t.after(() => {
    delete globalThis.requestAnimationFrame;
  });
  const w = workout(t, { target: 1 });
  act(() => w.root.root.findByProps({ accessibilityLabel: "Ask Coach" }).props.onPress());
  const notes = ["Using 35 kg", "Six reps"];
  for (const text of notes) {
    w.type("Ask Coach", text);
    const send = w.root.root.findByProps({ accessibilityLabel: "Send" });
    assert.equal(send.props.disabled, false);
    act(() => send.props.onPress());
  }
  const resume = w.root.root
    .findAllByType(Button)
    .find((b) => b.props.label.startsWith("Resume"));
  act(() => resume.props.onPress());
  w.type("Weight (kg)", "35");
  w.press("Complete set");
  w.press("Save to log");
  assert.deepEqual(
    read("chat", [])
      .filter((m) => m.pending)
      .map((m) => m.content),
    notes,
  );
  assert.ok(list().some((row) => row.data.kg === 35));
});
test("an untouched tracker never logs the historical 25 kg default", (t) => {
  const ui = mount(t, Tracker, {});
  assert.equal(ui.button("Start set"), undefined);
  ui.press("Open assisted pull-ups");
  assertStartFooter(ui);
  ui.press("Complete set");
  const state = read("active");
  assert.deepEqual(state.weights, [null]);
  assert.equal(state.pace.history[0].kg, null);
  ui.press("End rest");
  assert.equal(read("active").pace.history[0].skipped, true);
});

test("correcting a single set keeps the timing, other loads and notes", (t) => {
  const efforts = [
    {
      kg: 25,
      started: 1000,
      finished: 2000,
      restUntil: 62000,
      restEnded: 45000,
      skipped: true,
    },
    { kg: 35, started: 45000, finished: 180000, reason: "Waiting" },
  ];
  const initial = {
    date: "2026-12-22",
    kind: "strength",
    exercise: "Press",
    kg: null,
    sets: [5, 6],
    notes: "5 reps @ 25 kg, 6 reps @ 35 kg\n5 reps felt easy",
    assisted: false,
    efforts,
  };
  let result;
  const ui = mount(t, Editor, {
    initial,
    done: (v) => {
      result = v;
    },
  });
  ui.type("Set 2 weight (kg)", "30,5");
  ui.press("Save workout");
  assert.deepEqual(result.efforts, [efforts[0], { ...efforts[1], kg: 30.5 }]);
  assert.equal(
    result.notes,
    "5 reps @ 25 kg, 6 reps @ 30.5 kg\n5 reps felt easy",
  );
});
test("resaving a mixed timed and untimed entry keeps just one load summary", (t) => {
  let record = {
    date: "2026-12-22", kind: "strength", exercise: "Press", assisted: false,
    sets: [5], kg: 10, efforts: [{ kg: 10, started: 1000, finished: 2000 }],
    notes: "Felt easy",
  };
  for (let i = 0; i < 2; i++) {
    const ui = mount(t, Editor, { initial: record, done: (v) => { record = v; } });
    if (!i) ui.type("Reps per set, separated by commas", "5, 6");
    ui.press("Save workout");
    assert.equal(record.notes, "5 reps @ 10 kg, 6 reps\nFelt easy");
  }
});

test("a resumed long set prompts once and carries its reason to Log", (t) => {
  const started = Date.now() - 125000;
  const ui = workout(t, { target: 1 }, {
    pace: { a: { started, history: [] } },
  });
  ui.type(
    "What made this set take longer? (optional)",
    "Waiting for equipment",
  );
  ui.press("Complete set");
  ui.press("Save to log");
  const [{ data }] = list();
  assert.equal(data.kg, 25);
  assert.equal(data.efforts[0].started, started);
  assert.equal(data.efforts[0].reason, "Waiting for equipment");
});
function selectTab(ui, name) {
  const tab = ui.root.root
    .findAllByType("Pressable")
    .find(
      (p) =>
        p.props.accessibilityRole === "tab" &&
        p.findByType("Text").children[0] === name,
    );
  act(() => tab.props.onPress());
}
test("Log gives the list keyed rows and groups dates beyond the initial window", (t) => {
  const empty = mount(t, App);
  selectTab(empty, "Log");
  assert.ok(empty.root.root.findByType("FlatList").props.ListEmptyComponent);
  act(() => empty.root.unmount());
  saveWorkout(Array.from({ length: 14 }, (_, i) => ({
    kind: "note",
    date: i < 2 ? "2026-03-01" : "2026-03-02",
    notes: "Note " + i,
  })), []);
  const ui = mount(t, App);
  selectTab(ui, "Log");
  const { data, renderItem, keyExtractor } = ui.root.root.findByType("FlatList").props;
  assert.equal(data.length, 14);
  const row = (index) => renderItem({ item: data[index], index });
  assert.equal(keyExtractor(data[12]), data[12].id);
  const first = mount(t, () => row(12));
  const second = mount(t, () => row(13));
  assert.match(JSON.stringify(first.root.toJSON()), /Mar 1, 2026/);
  assert.doesNotMatch(JSON.stringify(second.root.toJSON()), /Mar 1, 2026/);
  act(() => first.root.root.findAllByType("Pressable")[0].props.onPress());
  assert.deepEqual(ui.root.root.findByType(Editor).props.initial, data[12].data);
});
function openCoach(t, messages = []) {
  write("chat", messages);
  const ui = mount(t, App);
  selectTab(ui, "Coach");
  const action = (label) =>
    ui.root.root
      .findAllByType("Pressable")
      .find((p) => p.props.accessibilityLabel === label);
  return { ...ui, action };
}

async function signedChat(t, fetcher, initial = []) {
  const { configureSession } = await import("../kestrel.ts");
  configureSession(
    () => "fake",
    () => {},
  );
  t.mock.method(globalThis, "fetch", (url, init) => {
    if (url.endsWith("/v1/responses")) {
      const body = JSON.parse(gunzipSync(new Uint8Array(init.body)));
      if (body.tools?.[0]?.name === "workout_history") return Response.json({ output: [] });
    }
    return fetcher(url, init);
  });
  globalThis.coachSignedIn = true;
  globalThis.requestAnimationFrame = (fn) => fn();
  t.after(() => {
    configureSession(
      () => null,
      () => {},
    );
    delete globalThis.coachSignedIn;
    delete globalThis.requestAnimationFrame;
  });
  const ui = openCoach(t, initial);
  async function until(predicate, attempts = 75) {
    for (let i = 0; i < attempts; i++) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
      if (predicate()) return;
    }
    assert.fail("Delivery did not reach expected state");
  }
  function send(text) {
    ui.type("Ask Coach", text);
    act(() => ui.action("Send").props.onPress());
  }
  return { ...ui, send, until };
}
const textReply = (text) =>
  Response.json(
    { output: [{ type: "message", content: [{ text }] }] },
    { headers: { "X-Request-ID": "x".repeat(43) } },
  );

test("voice appends editable words and keeps the recording local", async t => {
  const calls = [];
  const ui = await signedChat(t, async (_, init) => {
    calls.push(decodeCoach(init));
    return textReply("Okay");
  });
  let choices;
  t.mock.method(Alert, "alert", (_, __, buttons) => { choices = buttons; });
  ui.type("Ask Coach", "Rows");
  act(() => ui.action("Voice message").props.onPress());
  await act(async () => choices[0].onPress());
  assert.equal(speech.options.lang, "en-US");
  assert.equal(read("speechLanguage"), "en-US");
  assert.equal(ui.action("Send").props.disabled, true);
  const interim = "on each side ".repeat(15) + "before my last set";
  act(() => {
    events.result({isFinal:true, results:[{transcript:"ten reps"}]});
    events.result({isFinal:false, results:[{transcript:interim}]});
  });
  const preview = ui.root.root.findByProps({children: "ten reps " + interim});
  assert.equal(preview.props.numberOfLines, undefined);
  const scroll = preview.parent;
  assert.equal(scroll.type, "ScrollView");
  const scrollToEnd = t.mock.fn();
  scroll.props.ref.current = {scrollToEnd};
  scroll.props.onContentSizeChange(320, 180);
  assert.deepEqual(scrollToEnd.mock.calls[0].arguments, [{animated:false}]);
  act(() => {
    events.result({isFinal:false, results:[{transcript:"on each side"}]});
    events.audioend({uri:"file:///cache/chat-abc.wav"});
    ui.action("Stop listening").props.onPress();
  });
  assert.equal(ui.root.root.findByProps({accessibilityLabel:"Ask Coach"}).props.value,"Rows ten reps on each side");
  selectTab(ui, "Train");
  selectTab(ui, "Coach");
  assert.ok(ui.action("Play voice message"));
  ui.send("Rows nine reps");
  await ui.until(() => read("chat").length === 2);
  assert.deepEqual(read("chat")[0].audio, ["chat-abc.wav"]);
  assert.deepEqual(calls[0].input.at(-1), {role:"user", content:"Rows nine reps"});
});

test("offline sends wait without spending retries and resume after Android reconnects", async t => {
  let requests = 0;
  globalThis.testConnected = false;
  t.after(() => { delete globalThis.testConnected; });
  const ui = await signedChat(t, async () => { requests++; return textReply("Received"); });
  const timer = ui.action("Rest 90s").props.onPress;
  ui.type("Ask Coach", "Unsaved");
  assert.equal(ui.action("Rest 90s"), undefined);
  act(() => timer());
  assert.equal(ui.root.root.findByProps({ accessibilityLabel: "Ask Coach" }).props.value, "Unsaved");
  ui.send("How should I warm up?");
  act(() => timer());
  assert.equal(read("chat").length, 1);
  assert.equal(ui.action("Rest 90s"), undefined);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
  assert.equal(requests, 0);
  assert.equal(read("chat")[0].pending.state, "queued");
  assert.equal(read("chat")[0].pending.retries, undefined);
  globalThis.testConnected = true;
  selectTab(ui, "Train");
  selectTab(ui, "Coach");
  await ui.until(() => read("chat").length === 2);
  assert.equal(requests, 1);
});

test("losing the radio after a receipt returns the question to the queue immediately", async t => {
  let pipe, cancelled = false;
  const ui = await signedChat(t, async () => new Response(new ReadableStream({
    start(controller) {
      pipe = controller;
      controller.enqueue(Buffer.from('\n"A partial answer"\n'));
    },
    cancel() { cancelled = true; },
  }), { headers: { "Content-Type": "application/x-ndjson" } }));
  t.after(() => {
    delete globalThis.testConnected;
    if (!cancelled) pipe?.close();
  });
  ui.send("How should I warm up?");
  await ui.until(() => !!pipe);
  const id = read("chat")[0].pending.id;
  globalThis.testConnected = false;
  selectTab(ui, "Train");
  selectTab(ui, "Coach");
  await ui.until(() => cancelled && read("chat")[0].pending.state === "queued");
  assert.equal(read("chat")[0].pending.id, id);
  assert.equal(read("chat").length, 1);
  assert.equal(read("chat")[0].pending.retries, 1);
});

test("an explicit rest timer works locally and never changes the active plan", async t => {
  let calls = 0;
  const ui = await signedChat(t, async () => { calls++; return textReply("Model reply"); });
  ui.send("Rest 90 seconds");
  assert.equal(read("chat").at(-1).widget.target, 90);
  ui.send("راحة ٢ دقيقة");
  assert.equal(read("chat").at(-1).widget.target, 120);
  assert.equal(calls, 0);
  ui.send("Is 90 seconds enough rest?");
  await ui.until(() => read("chat").at(-1).content === "Model reply");
  assert.equal(calls, 1);
});

test("live set counts use confirmed progress in either language without rewriting the workout", async t => {
  const active = { role: "assistant", content: "", plan: { title: "Test", steps: [
    { kind: "sets", label: "Rows", id: "a", target: 3, repsPerSet: 8, kg: 5, details: "" },
  ] }, session: { date: "2026-12-24", current: "a", sets: { a: [{kg:5,reps:7}] }, done: [] } };
  let calls = 0;
  const ui = await signedChat(t, async () => { calls++; return textReply("Online"); }, [active]);
  ui.send("How many sets do I have left?");
  assert.match(read("chat").at(-1).content, /1 of 3 sets done, 2 left/);
  ui.send("كم مجموعة باقي؟");
  assert.match(read("chat").at(-1).content, /باقي 2/);
  assert.deepEqual(read("chat")[0], active);
  assert.equal(calls, 0);
  ui.send("How many more sets should I do?");
  await ui.until(() => read("chat").at(-1).content === "Online");
  assert.equal(calls, 1);
});

test("offline plan questions use the same order, reps and rest as the workout screen", async t => {
  const active = { role: "assistant", content: "", plan: { title: "Test", steps: [
    { kind: "sets", label: "Rows", id: "a", target: 3, repsPerSet: 8, kg: 5, details: "" },
    { kind: "sets", label: "Press", id: "b", target: 3, repsPerSet: 7, restSeconds: 0, details: "" },
    { kind: "sets", label: "Curls", id: "c", target: 2, repsPerSet: 6, details: "" },
  ] }, session: { date: "2026-12-24", current: "b", sets: {}, done: ["c"], skipped: ["c"] } };
  let calls = 0;
  const ui = await signedChat(t, async () => { calls++; return textReply("Online"); }, [active]);
  const visible = value => ui.root.root.findAllByType("Text").some(node => node.children.includes(value));
  act(() => ui.action("Next exercise").props.onPress());
  assert.ok(visible("Next exercise · Rows"));
  assert.deepEqual(read("chat"), [active]);
  ui.send("شو التمرين اللي بعده؟");
  assert.match(read("chat").at(-1).content, /التمرين التالي · Rows/);
  act(() => ui.action("Rep target").props.onPress());
  assert.ok(visible("Press · 7 reps per set."));
  assert.equal(read("chat").length, 3);
  ui.send("كم الراحة بين المجموعات؟");
  assert.match(read("chat").at(-1).content, /0 ثانية/);
  assert.deepEqual(read("chat")[0], active);
  assert.equal(calls, 0);
  ui.send("Should I change my rep target?");
  await ui.until(() => read("chat").at(-1).content === "Online");
  assert.equal(calls, 1);
});

test("workout buttons stay local during a queued turn and add no bytes to its context", async t => {
  const active = { role: "assistant", content: "", plan: { title: "Test", steps: [
    { kind: "sets", label: "Rows", id: "a", target: 3, repsPerSet: 8, kg: 5, details: "" },
  ] }, session: { date: "2026-12-24", current: "a", sets: {}, done: [] } };
  globalThis.testConnected = false;
  t.after(() => { delete globalThis.testConnected; });
  const requests = [];
  const ui = await signedChat(t, async (_, init) => {
    requests.push(JSON.parse(gunzipSync(new Uint8Array(init.body))));
    return textReply("Online");
  }, [active]);
  ui.send("Is this heavy enough?");
  const before = read("chat");
  assert.equal(before.at(-1).pending.state, "queued");
  const visible = () => ui.root.root.findAllByType("Text").some(n => n.children.includes("Rows · 8 reps per set."));
  act(() => ui.action("Rep target").props.onPress());
  assert.ok(visible());
  act(() => ui.action("Rep target").props.onPress());
  assert.ok(!visible());
  assert.deepEqual(read("chat"), before);
  assert.equal(requests.length, 0);
  globalThis.testConnected = true;
  selectTab(ui, "Train");
  selectTab(ui, "Coach");
  await ui.until(() => read("chat").at(-1).content === "Online");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].input.at(-1).content, "Is this heavy enough?");
  assert.equal(requests[0].input.length, 3);
});

test("provisional text is visible and never enters history or diagnostic data", async t => {
  let pipe;
  const ui = await signedChat(t, async () => new Response(new ReadableStream({
    start(controller) {
      pipe = controller;
      controller.enqueue(Buffer.from('\n"Begin slowly"\n'));
    },
  }), { headers: { "Content-Type": "application/x-ndjson" } }));
  ui.send("How should I warm up?");
  const visible = value => ui.root.root.findAllByType("Text").some(node => node.children.includes(value));
  await ui.until(() => visible("Begin slowly"));
  assert.equal(ui.root.root.findAllByProps({ accessibilityLabel: "Coach is replying" }).length, 0);
  assert.equal(read("chat").length, 1);
  assert.equal(read("chat")[0].pending.state, "sending");
  assert.ok(!JSON.stringify(read("coachEvents")).includes("Begin slowly"));
  await act(async () => {
    pipe.enqueue(Buffer.from('{"output":[{"type":"message","content":[{"text":"Start light."}]}]}\n'));
    pipe.close();
  });
  await ui.until(() => read("chat").length === 2);
  assert.ok(!visible("Begin slowly"));
  assert.equal(read("chat")[1].content, "Start light.");
  assert.ok(read("coachEvents").find(e => e.stage === "response").previewMs >= 0);
});

test("queued media sends one photo, keeps voice local and reuses observations", async (t) => {
  const calls = [];
  const ui = await signedChat(t, async (url, init) => {
    if (url.endsWith("/v1/responses")) {
      calls.push(JSON.parse(gunzipSync(new Uint8Array(init.body))));
      return Response.json({status:"completed",output:[{type:"message",content:[{text:"Row 35 kg"}]}]});
    }
    calls.push(decodeCoach(init));
    return textReply("Got it");
  }, [{role:"user", content:"Check this", photo:"chat-abc.jpg", audio:["chat-abc.wav"], pending:{state:"queued",id:"photo"}}]);
  await ui.until(() => read("chat").length === 2);
  assert.equal(read("chat")[0].photoDescription, "Row 35 kg");
  ui.send("How many reps?");
  await ui.until(() => read("chat").length === 4);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].input[0].content[0].image_url, "data:image/jpeg;base64,YQ==");
  for (const body of calls.slice(1)) {
    assert.match(body.input[1].content, /Check this.*Row 35 kg/s);
    assert.doesNotMatch(JSON.stringify(body), /chat-abc|base64/);
  }
  assert.doesNotMatch(JSON.stringify(calls), /wav/);
});

test("evicted photos fail visibly before a request", async (t) => {
  let requests = 0;
  const ui = await signedChat(t, async () => { requests++; return textReply("Unexpected"); },
    [{role:"user", content:"Check", photo:"chat-def.jpg", pending:{state:"queued",id:"missing"}}]);
  await ui.until(() => read("chat")[0].pending?.state === "failed");
  assert.match(read("chat")[0].pending.error, /Photo unavailable/);
  assert.equal(requests, 0);
});

test("malformed replies do not loop or leak data and later sends can proceed", async (t) => {
  const bodies = [];
  const ui = await signedChat(t, async (_, init) => {
    bodies.push(decodeCoach(init).input);
    if (bodies.length === 1)
      return Response.json({
        output: [{ type: "function_call", name: "plan", arguments: "{}" }],
      });
    return textReply("private answer");
  });
  ui.send("private question");
  await ui.until(() => read("chat")[0].pending?.state === "failed");
  const id = read("chat")[0].pending.id;
  ui.send("another question");
  await ui.until(() => read("chat").some((m) => m.role === "assistant"));
  assert.ok(!JSON.stringify(bodies[1]).includes("private question"));
  assert.equal(read("chat").at(-1).pending.id, id);
  assert.equal(ui.action("Retry message"), undefined);
  const events = read("coachEvents");
  assert.deepEqual(
    events.filter((e) => e.messageId === id).map((e) => e.stage),
    ["queued", "attempt", "response", "invalid", "failed"],
  );
  assert.equal(events.at(-2).requestId, "x".repeat(43));
  assert.doesNotMatch(JSON.stringify(events), /private|another question|fake/);
});

test("retry preserves FIFO, original id and photo observations without sending twice", async (t) => {
  let photos = 0;
  const turns = [];
  const ui = await signedChat(
    t,
    async (url, init) => {
      if (url.endsWith("/v1/responses")) {
        photos++;
        return Response.json({
          status: "completed",
          output: [{ type: "message", content: [{ text: "Row 35 kg" }] }],
        });
      }
      turns.push(decodeCoach(init).input.at(-1).content);
      if (turns.length === 1) return new Response("", { status: 503 });
      return textReply("Reply " + turns.length);
    },
    [
      {
        role: "user",
        content: "First",
        photo: "chat-abc.jpg",
        pending: { state: "queued", id: "photo" },
      },
    ],
  );
  await ui.until(() => read("chat")[0].pending?.retries === 1);
  assert.equal(ui.root.root.findAllByProps({ accessibilityLabel: "Coach is replying" }).length, 0);
  assert.ok(ui.root.root.findAllByType("Text").some(node => /^Retrying in [12]s$/.test(node.children[0])));
  ui.send("Second");
  assert.equal(ui.action("Retry message"), undefined);
  assert.equal(ui.action("Cancel message"), undefined);
  assert.equal(read("chat")[0].pending.id, "photo");
  await ui.until(() => !read("chat").some((m) => m.pending), 500);
  assert.equal(photos, 1);
  assert.equal(turns[0], turns[1]);
  assert.match(turns[1], /Row 35 kg/);
  assert.deepEqual(
    read("chat").map((m) => m.content),
    ["First", "Reply 2", "Second", "Reply 3"],
  );
  assert.equal(read("coachEvents").filter((e) => e.stage === "retry").length, 1);
});

test("sending never prompts for cancellation or blocks a follow-up", async (t) => {
  let release;
  const ui = await signedChat(t, async () => {
    if (release) return textReply("Second reply");
    return new Promise((resolve) => {
      release = resolve;
    });
  });
  ui.send("First");
  await ui.until(() => release);
  ui.send("Second");
  assert.equal(ui.action("Cancel message"), undefined);
  assert.equal(ui.action("Remove unsent message"), undefined);
  await act(async () => release(textReply("First reply")));
  await ui.until(() => read("chat").at(-1)?.content === "Second reply");
  assert.deepEqual(
    read("chat").map((m) => m.content),
    ["First", "First reply", "Second", "Second reply"],
  );
});

test("a readable reply survives an invalid workout card without a retry", async (t) => {
  const ui = await signedChat(t, async () =>
    Response.json({
      output: [
        {
          type: "function_call",
          name: "plan",
          arguments: JSON.stringify({
            mode: "create",
            reply: "Here is your workout",
            plan: { steps: [] },
          }),
        },
      ],
    }),
  );
  ui.send("Workout");
  await ui.until(() => read("chat").at(-1)?.cardUnavailable);
  assert.equal(read("chat").at(-1).content, "Here is your workout");
  assert.ok(
    ui.root.root
      .findAllByType("Text")
      .some((x) => x.children.join("").includes("No changes were applied")),
  );
  assert.equal(ui.action("Retry message"), undefined);
  assert.equal(read("coachEvents").at(-1).stage, "saved");
});

test("a network failure keeps its deadline when reopening Coach, without leaking exception text", async (t) => {
  let requests = 0;
  const ui = await signedChat(t, async () => {
    requests++;
    throw Error("sensitive exception");
  });
  ui.send("First");
  await ui.until(() => read("chat")[0].pending?.retries === 1);
  const due = read("chat")[0].pending.dueAt;
  for (const name of ["Train", "Coach"]) selectTab(ui, name);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
  assert.equal(requests, 1);
  assert.equal(read("coachEvents").at(-1).reason, "network");
  assert.doesNotMatch(
    JSON.stringify(read("coachEvents")),
    /sensitive exception/,
  );
  assert.equal(read("chat")[0].pending.dueAt, due);
});

test("diagnostics are bounded and logging failures do not fail a send", async (t) => {
  const { recordCoach, coachEvents } = await import("../store.ts");
  for (let i = 0; i < 305; i++) recordCoach(String(i), { stage: "queued" });
  assert.equal(coachEvents().length, 300);
  assert.equal(coachEvents()[0].messageId, "5");
  db.exec(
    "CREATE TEMP TRIGGER reject_events BEFORE INSERT ON settings WHEN NEW.key='coachEvents' BEGIN SELECT RAISE(FAIL,'unavailable'); END;",
  );
  t.after(() => db.exec("DROP TRIGGER reject_events"));
  const ui = await signedChat(t, async () => textReply("Success"));
  ui.send("Question");
  await ui.until(() => read("chat").at(-1)?.content === "Success");
  assert.ok(!read("chat").some((m) => m.pending));
});

test("typing keeps the transcript stable and a failed send retains the latest draft", (t) => {
  const history = [{ role: "assistant", content: "Earlier message" }];
  const ui = openCoach(t, history);
  const bubble = () => ui.root.root.findByProps({ selectable: true }).props;
  const value = () => ui.root.root.findByProps({ accessibilityLabel: "Ask Coach" }).props.value;
  ui.type("Ask Coach", "A");
  const before = bubble();
  ui.type("Ask Coach", "A longer draft");
  assert.ok(bubble() === before);
  selectTab(ui, "Train");
  selectTab(ui, "Coach");
  assert.equal(value(), "A longer draft");
  db.exec(
    "CREATE TEMP TRIGGER reject_draft BEFORE INSERT ON settings WHEN NEW.key='chat' BEGIN SELECT RAISE(FAIL,'full'); END;",
  );
  t.after(() => db.exec("DROP TRIGGER IF EXISTS reject_draft"));
  tapControl(ui, "Send");
  assert.equal(value(), "A longer draft");
  assert.deepEqual(read("chat"), history);
  db.exec("DROP TRIGGER reject_draft");
  ui.type("Ask Coach", "A longer draft updated");
  const frame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (fn) => fn();
  t.after(() => { globalThis.requestAnimationFrame = frame; });
  tapControl(ui, "Send");
  assert.equal(read("chat").at(-1).content, "A longer draft updated");
  assert.equal(value(), "");
});

test("Coach starter fills the composer without sending or storing a message", (t) => {
  const { root, action } = openCoach(t);
  for (const prompt of [
    "Plan a strength workout",
    "Plan an endurance workout",
    "Plan a bodybuilding workout",
  ]) {
    const starter = root.root
      .findAllByType("Pressable")
      .find((p) =>
        p.findAllByType("Text").some((x) => x.children.includes(prompt)),
      );
    assert.ok(action("Data sharing and API charges"));
    act(() => starter.props.onPress());
    assert.equal(
      root.root.findByProps({ accessibilityLabel: "Ask Coach" }).props.value,
      prompt,
    );
    assert.equal(action("Send").props.disabled, false);
    assert.deepEqual(read("chat"), []);
    act(() => root.root.findByProps({ accessibilityLabel: "Ask Coach" }).props.onChangeText(""));
  }
});

test("Coach progress follows real phases and stops on failure or disconnect", t => {
  const progress = durableState(() => undefined, () => {});
  const props = { progress, signedIn: true, delivery: { state: "sending" } };
  const { root } = mount(t, DeliveryStatus, props);
  const labels = () => root.root.findAllByType("Text").map(n => n.children.join(""));
  for (const [phase, label] of [
    ["photo", "Reading your photo"], ["plan", "Building your workout"],
    ["review", "Checking your workout"],
  ]) {
    act(() => progress.commit({ phase }));
    assert.deepEqual(labels(), [label]);
  }
  act(() => root.update(React.createElement(DeliveryStatus, { ...props, offline: true })));
  assert.deepEqual(labels(), ["Connection lost · Message saved"]);
  act(() => root.update(React.createElement(DeliveryStatus, {
    ...props, delivery: { state: "failed", error: "Try again" },
  })));
  assert.deepEqual(labels(), ["Try again"]);
  act(() => root.update(null));
  act(() => progress.commit({ phase: "thinking", text: "Late preview" }));
  assert.equal(root.toJSON(), null);
});

test("chat hides delivery clutter and reveals message timestamps on tap", async (t) => {
  let release;
  const ui = await signedChat(t, async () => new Promise((r) => {
    release = r;
  }));
  const texts = () =>
    ui.root.root.findAllByType("Text").map((x) => x.children.join(""));

  ui.send("Quick warmup?");
  await ui.until(() => release);
  assert.ok(!texts().some((s) => /OpenAI|Waiting for Coach|^Sent$/i.test(s)));
  const indicators = () => ui.root.root.findAllByProps({ accessibilityLabel: "Coach is replying" });
  assert.equal(indicators().length, 1);
  const bubble = indicators()[0];
  assert.equal(bubble.props.style.at(-1).alignSelf, "flex-start");
  const dots = bubble.findAllByType("Animated.View").filter(n => n.props.style.width === 6);
  assert.equal(dots.length, 3);
  assert.ok(dots.every(n => n.props.style.transform[0].translateY === 0));
  assert.equal(ui.root.root.findByType(DeliveryStatus).parent.type, "ScrollView");
  const pending = read("chat");
  const at = new Date(pending[0].at);
  const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()]
    .map(part => String(part).padStart(2, "0")).join("-");
  const transcript = coachExport(day, pending, read("coachEvents"));
  assert.deepEqual(transcript.messages.map(m => m.content), ["Quick warmup?"]);
  assert.doesNotMatch(JSON.stringify(transcript), /Thinking it over|Coach is replying/);
  selectTab(ui, "Train");
  assert.equal(indicators().length, 0);
  selectTab(ui, "Coach");
  assert.equal(indicators().length, 1);
  await act(async () => {
    release(textReply("Five minutes easy."));
    await new Promise((r) => setTimeout(r, 20));
  });
  await ui.until(() => read("chat").at(-1)?.role === "assistant");
  const saved = read("chat");
  assert.equal(indicators().length, 0);
  assert.equal(typeof saved[0].at, "number");
  assert.equal(typeof saved[1].at, "number");
  assert.ok(!texts().includes("Sent"));

  const userText = ui.root.root
    .findAllByType("Text")
    .find((x) => x.children.join("") === "Quick warmup?");
  const before = texts();
  assert.ok(!before.some((s) => /\d:\d\d/.test(s)));
  act(() => userText.props.onPress());
  const afterTap = texts();
  assert.equal(afterTap.length, before.length + 1);
  assert.ok(afterTap.some((s) => /\d:\d\d/.test(s)));
  act(() => userText.props.onPress());
  assert.equal(texts().length, before.length);
  assert.ok(!texts().some((s) => /\d:\d\d/.test(s)));
});

test("one resume action leads back to the current set even with older plans", (t) => {
  const plan = {
    title: "Leg day",
    steps: [
      {
        id: "a",
        kind: "sets",
        label: "Leg press",
        target: 3,
        repsPerSet: 8,
        details: "",
      },
    ],
  };
  const ui = openCoach(t, [
    { role: "assistant", content: "Old", plan: { ...plan, title: "Old plan" } },
    {
      role: "assistant",
      content: "Ready",
      plan,
      session: {
        current: "a",
        done: [],
        sets: { a: [{ reps: 8 }] },
        date: "2026-12-22",
      },
    },
  ]);
  assert.equal(ui.action("Start workout"), undefined);
  assert.ok(
    ui.root.root
      .findAllByType("Text")
      .some((x) => x.children.join("") === "Set 2 of 3"),
  );
  act(() => ui.action("Expand workout, Old plan").props.onPress());
  assert.equal(ui.action("Start workout"), undefined);
  const oldStep = ui.root.root.findByProps({
    accessibilityHint: "Open a tracker for this exercise",
  });
  assert.equal(oldStep.props.disabled, true);
  ui.press("Resume");
  assert.ok(ui.button("Complete set"));
});

function coachExercise(t, progress = {}) {
  const plan = {
    title: "Gym",
    steps: [
      { id: "a", label: "Press", kind: "sets", target: 3, repsPerSet: 6 },
      { id: "b", label: "Walk", kind: "timer", target: 60 },
    ],
  };
  const sets = { a: [{ reps: 6 }] };
  const session = { current: "a", date: "2026-12-22", done: [], sets, ...progress };
  const ui = openCoach(t, [{ role: "assistant", content: "Ready", plan, session }]);
  act(() => ui.action("Expand workout, Gym").props.onPress());
  const steps = ui.root.root.findAllByType("Pressable")
    .filter((p) => p.props.accessibilityHint === "Open a tracker for this exercise");
  act(() => steps[1].props.onPress());
  return { ui, session };
}

test("Coach cannot switch away from a started set", (t) => {
  const { session } = coachExercise(t, {
    pace: { a: { started: Date.now(), history: [] } },
  });
  assert.deepEqual(read("chat")[0].session, session);
});

test("Coach opens the selected live exercise without losing earlier sets", (t) => {
  const { ui, session } = coachExercise(t);
  assert.equal(read("chat")[0].session.current, "b");
  assert.deepEqual(read("chat")[0].session.sets, session.sets);
  assert.ok(ui.button("Complete exercise"));
});

test("an expired workout timer stops rendering on shared clock ticks", async (t) => {
  const timer = { id: "a", kind: "timer", label: "Walk", target: 60 };
  let renders = 0;
  const ui = mount(t, React.Profiler, {
    id: "workout",
    onRender: () => renders++,
    children: React.createElement(Workout, {
      p: { title: "Gym", steps: [timer] },
      v: { current: "a", sets: {}, done: [], timer: { ...timer, until: Date.now() - 1 } },
    }),
  });
  assert.equal(ui.button("Complete exercise").disabled, false);
  const initial = renders;
  await act(async () => {
    await new Promise((resolve) => {
      const stop = subscribeClock(() => {
        stop();
        resolve();
      });
    });
  });
  assert.equal(renders, initial);
});

test("compact timer reveals pause and reset only after starting", (t) => {
  const ui = openCoach(t, [
    {
      role: "assistant",
      content: "Rest",
      widget: { kind: "timer", target: 90, label: "Rest" },
    },
  ]);
  assert.equal(ui.action("Reset"), undefined);
  act(() => ui.action("Start").props.onPress());
  assert.ok(read("chat")[0].widget.until);
  act(() => ui.action("Pause").props.onPress());
  assert.ok(ui.action("Resume"));
  const paused = read("chat")[0].widget.value;
  act(() => ui.action("+15s").props.onPress());
  assert.equal(read("chat")[0].widget.value, paused + 15);
  assert.equal(read("chat")[0].widget.until, undefined);
  act(() => ui.action("Resume").props.onPress());
  const until = read("chat")[0].widget.until;
  act(() => ui.action("−15s").props.onPress());
  assert.ok(read("chat")[0].widget.until < until);
  act(() => ui.action("Reset").props.onPress());
  assert.ok(ui.action("Start"));
});
function tapControl(ui, label) {
  const control = ui.root.root
    .findAllByType("Pressable")
    .find((x) => x.props.accessibilityLabel === label);
  assert.ok(control && !control.props.disabled, label);
  act(() => control.props.onPress());
}
test("a drop survives restart and logs both weights under one timed set", (t) => {
  const w = workout(t, { target: 2, label: "Lat pulldown" });
  assert.equal(w.root.root.findAllByProps({ accessibilityLabel: "How to: Lat pulldown" }).length, 0);
  w.press("Start set");
  const started = w.state().v.pace.a.started;
  w.type("Weight (kg)", "40");
  tapControl(w, "Change mid-set");
  w.type("Reps already done", "6");
  assert.ok(w.button("Continue set").disabled);
  w.type("Next weight (kg)", "30");
  w.press("Continue set");
  assert.equal(w.state().v.pace.a.started, started);
  act(() => w.root.unmount());
  const resumed = mount(t, App);
  resumed.type("Reps", "4");
  resumed.press("Complete set");
  const log = w.log();
  assert.deepEqual(log.sets, [10]);
  assert.equal(log.kg, null);
  assert.equal(log.efforts[0].started, started);
  assert.deepEqual(log.efforts[0].parts, [
    { kg: 40, reps: 6 },
    { kg: 30, reps: 4 },
  ]);
  assert.equal(log.notes, "6 reps @ 40 kg + 4 reps @ 30 kg");
  const rest = w.state().v.rest;
  tapControl(resumed, "Decrease by 2.5 kg");
  assert.equal(w.state().v.loads.a, 27.5);
  assert.equal(w.state().v.rest, rest);
  assert.deepEqual(w.log(), log);
});
test("undoing a split restores the previous weight and reps", (t) => {
  const w = workout(t);
  w.type("Weight (kg)", "20");
  tapControl(w, "Change mid-set");
  w.type("Reps already done", "5");
  w.type("Next weight (kg)", "12.5");
  w.press("Continue set");
  w.press("Undo split");
  w.press("Complete set");
  assert.equal(w.log().kg, 20);
  assert.deepEqual(w.log().sets, [5]);
});
test("guide matches distinguish attachments, machines and unsupported movements", async () => {
  const { guideIds, guides, identifyGuide, selectionModels } =
    await import("../guides.ts");
  assert.deepEqual(selectionModels, { legCurl: "M990", extension: "M991" });
  assert.deepEqual(guideIds, ["extension", "legCurl", "legPress", "rotaryPress", "triceps", "upperBack", "lat", "pureCalf", "walk"]);
  assert.equal(identifyGuide("Standing cable chest press"), undefined);
  assert.equal(identifyGuide("Seated cable row", false, "row"), undefined);
  assert.equal(identifyGuide("Arm extension"), "triceps");
  for (const id of guideIds) {
    assert.equal(identifyGuide(guides[id][0]), id);
    if (id !== "upperBack" && id !== "pureCalf" && id !== "rotaryPress") assert.match(guides[id][3], /^[A-Za-z0-9_-]{11}$/);
  }
  assert.equal(identifyGuide("Tricep pushdown (rope)"), undefined);
  assert.equal(identifyGuide("Pull-ups", true), undefined);
  assert.equal(identifyGuide("Rest after treadmill"), undefined);
  assert.equal(identifyGuide("Dumbbell chest press"), undefined);
  for (const name of [
    "Cable leg curl",
    "Leg curl (cable)",
    "Seated cable hamstring curl",
    "Technogym M990",
    "D6990",
  ])
    assert.equal(identifyGuide(name, false, "curl"), "legCurl");
  assert.equal(identifyGuide("M99100-ANVP"), "extension");
  assert.equal(
    identifyGuide("Cable leg extension", false, "overhead"),
    "extension",
  );
  assert.equal(identifyGuide("Cable curl"), undefined);
  assert.equal(
    identifyGuide("Standing cable leg curl", false, "legCurl"),
    undefined,
  );
  assert.equal(
    identifyGuide("Plate-loaded leg press", false, "legPress"),
    "rotaryPress",
  );
  assert.equal(identifyGuide("Horizontal leg press"), "legPress");
  assert.equal(identifyGuide("Unassisted pull-up"), undefined);
});
test("tracker saves multiple drops, assistance, and the next lower load", (t) => {
  let result;
  const ui = mount(t, Tracker, {
    edit: (data) => {
      result = data;
    },
  });
  ui.press("Setup");
  ui.type("Weight (kg), blank if unknown", "35");
  ui.press("Done");
  for (const [reps, kg] of [
    ["5", "30"],
    ["3", "25"],
  ]) {
    tapControl(ui, "Change mid-set");
    ui.type("Reps already done", reps);
    ui.type("Next weight (kg)", kg);
    ui.press("Continue set");
  }
  ui.type("Reps", "2");
  ui.press("Complete set");
  tapControl(ui, "Decrease by 5 kg");
  ui.press("End rest");
  ui.press("Complete set");
  ui.press("Finish early");
  assert.equal(result.sets[0], 10);
  assert.deepEqual(result.efforts[0].parts, [
    { kg: 35, reps: 5 },
    { kg: 30, reps: 3 },
    { kg: 25, reps: 2 },
  ]);
  assert.equal(result.efforts[1].kg, 20);
  assert.equal(result.assisted, true);
  assert.equal(entry.safeParse(result).success, true);
});
for (const [label, id] of [
  ["Cable leg curl", "M990"],
  ["Leg extension", "M991"],
]) {
  test(
    id + " Focus controls keep demonstration and session independent",
    (t) => {
      const w = workout(t, { label, guideId: "curl" });
      w.press("Start set");
      const start = w.state().v.pace.a.started;
      assert.equal(w.button("Interactive 3D"), undefined);
      act(() => w.root.root.findByProps({ accessibilityLabel: "Exercise demonstration" }).props.onLongPress());
      tapControl(w, "Interactive 3D");
      for (const control of ["Pause", "Hide figure", "Reset view"])
        assert.equal(w.root.root.findAllByProps({ accessibilityLabel: control }).length, 0);
      assert.equal(w.state().v.pace.a.started, start);
      assert.equal(w.log(), undefined);
      w.type("Weight (kg)", "42.5");
      tapControl(w, "Decrease by 2.5 kg");
      tapControl(w, "Change mid-set");
      w.type("Reps already done", "6");
      w.type("Next weight (kg)", "30");
      w.press("Continue set");
      w.type("Reps", "4");
      w.press("Complete set");
      assert.deepEqual(w.log().efforts[0].parts, [
        { kg: 40, reps: 6 },
        { kg: 30, reps: 4 },
      ]);
      assert.equal(w.log().efforts[0].started, start);
      w.press("Skip rest");
      w.press("Complete set");
      assert.deepEqual(w.log().sets, [10, 6]);
    },
  );
}
test("manual leg machine tracker records load instead of default pull-up assistance", (t) => {
  let result;
  const ui = mount(t, Tracker, {
    edit: (data) => {
      result = data;
    },
  });
  ui.press("Setup");
  ui.type("Exercise", "Leg extension");
  ui.press("Done");
  tapControl(ui, "Interactive 3D");
  tapControl(ui, "Hide figure");
  ui.type("Weight (kg)", "25");
  ui.type("Reps", "8");
  ui.press("Complete set");
  ui.press("Finish early");
  assert.equal(result.assisted, false);
  assert.equal(result.kg, 25);
  assert.deepEqual(result.sets, [8]);
});
for (const [label, visual] of [
  ["Leg press", "VideoView"],
  ["Chest press", "VideoView"],
  ["Chest Press (M970)", "VideoView"],
  ["Shoulder press", "VideoView"],
  ["Low Row", "VideoView"],
  ["Dumbbell curl", "VideoView"],
  ["Push-up", "VideoView"],
  ["Custom exercise", null],
  ["Cable curl", null],
]) {
  test(
    label + " opens Focus with the appropriate demonstration for a saved plan",
    (t) => {
      const ui = workout(t, {
        label,
        kg: 30,
        target: 5,
        repsPerSet: 5,
        restSeconds: 75,
      });
      assert.equal(ui.button("Complete set").tone, "focus");
      assert.ok(
        ui.root.root.findAllByType(visual || "VideoView").length ===
          (visual ? 1 : 0),
      );
      if (visual) {
        assert.equal(ui.button("Interactive 3D"), undefined);
        act(() => ui.root.root.findByProps({ accessibilityLabel: "Exercise demonstration" }).props.onLongPress());
        tapControl(ui, "Interactive 3D");
        assert.equal(ui.root.root.findAllByType("GLView").length, 1);
      }
      if (label.startsWith("Chest")) {
        tapControl(ui, "Vertical");
        tapControl(ui, "Close-up");
        tapControl(ui, "Horizontal");
        tapControl(ui, "Full view");
      }
      assert.equal(ui.button("Use suggested 30 kg"), undefined);
      ui.press("Start set");
      ui.press("Complete set");
      assert.deepEqual(ui.log().sets, [5]);
      assert.equal(ui.log().kg, 30);
      assert.ok(ui.button("Skip rest"));
      tapControl(ui, "Decrease by 5 kg");
      ui.press("Skip rest");
      assert.equal(ui.state().v.loads.a, 25);
      assert.equal(ui.button("Complete set").tone, "focus");
    },
  );
}

test("paused guides stop polling, redraw on demand and resume one loop", (t) => {
  const request = globalThis.requestAnimationFrame;
  const cancel = globalThis.cancelAnimationFrame;
  const frames = new Map();
  let id = 0, draws = 0;
  globalThis.requestAnimationFrame = (run) => {
    frames.set(++id, run);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  t.after(() => {
    globalThis.requestAnimationFrame = request;
    globalThis.cancelAnimationFrame = cancel;
  });
  function tick(ms) {
    assert.equal(frames.size, 1);
    const [run] = frames.values();
    frames.clear();
    run(ms);
  }
  const ui = mount(t, Motion, { id: "M990" });
  tapControl(ui, "Interactive 3D");
  const start = () => ui.root.root.findByType("GLView").props.onContextCreate({
    pixelStorei() {}, drawingBufferWidth: 320,
    drawingBufferHeight: 266,
    endFrameEXP() { draws++; },
  });
  start();
  tick(0);
  tapControl(ui, "Pause");
  tick(16);
  assert.equal(draws, 1);
  assert.equal(frames.size, 0);
  tapControl(ui, "Hide figure");
  tapControl(ui, "Reset view");
  tick(5000);
  assert.equal(draws, 2);
  assert.equal(frames.size, 0);
  start();
  tick(5100);
  assert.equal(draws, 3);
  assert.equal(frames.size, 0);
  tapControl(ui, "Play");
  tick(6000);
  tick(6016);
  assert.equal(draws, 5);
  act(() => ui.root.unmount());
  assert.equal(frames.size, 0);
});

test("every guide animates finite 3D geometry with no photo UI", async (t) => {
  const { guideIds, guides } = await import("../guides.ts");
  for (const id of guideIds) {
    const frames = [];
    const demo = createExerciseScene(
      id,
      1.12,
      {
        render(scene, camera) {
          scene.updateMatrixWorld();
          camera.updateMatrixWorld();
          const points = [];
          scene.traverseVisible((mesh) => {
            if (!mesh.isMesh) return;
            assert.ok(mesh.matrixWorld.elements.every(Number.isFinite), id);
            points.push(mesh.matrixWorld.toArray());
          });
          frames.push(points);
        },
        dispose() {},
      },
      () => {},
    );
    for (const time of [0, 0.24, 0.5]) demo.draw(time, 1.02, 0.135, true);
    demo.draw(0.5, 1.02, 0.135, false);
    assert.notDeepEqual(frames[0], frames[1], id);
    assert.ok(frames[3].length < frames[2].length, id);
    demo.dispose();
    const ui = workout(t, {
      label: guides[id][0],
      guideId: id,
      assisted: id === "pullup",
    });
    assert.equal(ui.root.root.findAllByType("Image").length, 0, id);
    const liveOnly = ["pureCalf", "rotaryPress", "upperBack"].includes(id);
    assert.equal(ui.root.root.findAllByType("VideoView").length, liveOnly ? 0 : 1, id);
    if (!liveOnly) {
      act(() => ui.root.root.findByProps({ accessibilityLabel: "Exercise demonstration" }).props.onLongPress());
      tapControl(ui, "Interactive 3D");
    }
    assert.equal(ui.root.root.findAllByType("GLView").length, 1, id);
    act(() => ui.root.unmount());
  }
});
test("dragging across wrapped rows previews the order and only commits on drop", (t) => {
  const move = t.mock.fn();
  const ui = mount(t, ReorderList, {
    rows: ["Squats", "Long exercise name", "Press"].map((label) => ({
      key: label, label, content: null,
    })),
    move,
  });
  const list = () => ui.root.root.findByType("ScrollView").props;
  const grip = () => ui.root.root.findAllByType("View")
    .find((v) => v.props.accessibilityLabel === "Reorder Squats").props;
  const layout = (y, height) => ({ nativeEvent: { layout: { y, height } } });
  list().onLayout(layout(0, 500));
  const rows = ui.root.root.findAllByType("View").filter((v) => v.props.onLayout);
  rows[0].props.onLayout(layout(0, 68));
  rows[1].props.onLayout(layout(68, 120));
  rows[2].props.onLayout(layout(188, 68));
  const drag = () => {
    assert.ok(grip().onStartShouldSetResponder());
    act(() => grip().onResponderGrant({ nativeEvent: { pageY: 40 } }));
    act(() => grip().onResponderMove({ nativeEvent: { pageY: 225 } }));
    assert.equal(list().scrollEnabled, false);
    assert.equal(move.mock.callCount(), 0);
  };
  drag();
  act(() => grip().onResponderTerminate());
  assert.equal(list().scrollEnabled, true);
  drag();
  act(() => grip().onResponderRelease());
  assert.equal(list().scrollEnabled, true);
  assert.deepEqual(move.mock.calls.map((call) => call.arguments), [[0, 2]]);
});

test("build, reorder and edit offline, then remove the current exercise", (t) => {
  const ui = mount(t, App);
  assert.equal(ui.button("Complete set"), undefined);
  ui.press("Build a workout");
  ui.press("Upper Back");
  ui.press("Save exercise");
  ui.press("Add exercise");
  ui.press("Machine triceps extension");
  ui.press("Save exercise");
  const grip = () => ui.root.root.findAllByType("View")
    .find((v) => v.props.accessibilityLabel === "Reorder Upper Back").props;
  const adjust = (actionName) =>
    act(() => grip().onAccessibilityAction({ nativeEvent: { actionName } }));
  adjust("decrement");
  assert.equal(grip().accessibilityValue.now, 1);
  adjust("increment");
  assert.equal(grip().accessibilityValue.now, 2);
  adjust("decrement");
  assert.equal(grip().accessibilityValue.now, 1);
  tapControl(ui, "Remove Upper Back");
  ui.press("Undo");
  assert.equal(grip().accessibilityValue.now, 1);
  ui.press("Start workout");
  const state = () => read("chat", [])[0];
  assert.equal(state().plan.steps[0].label, "Upper Back");
  ui.press("Edit workout");
  tapControl(ui, "Remove Upper Back");
  tapControl(ui, "Edit Machine triceps extension");
  ui.type("Reps per set", "7");
  ui.press("Save exercise");
  ui.press("Save changes");
  assert.equal(state().session.current, state().plan.steps[0].id);
  ui.press("Complete set");
  assert.deepEqual(summary(state().plan, state().session)[0].sets, [7]);
  ui.press("Edit workout");
  assert.ok(!ui.root.root.findAllByType("Pressable").some((p) =>
    p.props.accessibilityLabel === "Remove Machine triceps extension"));
  tapControl(ui, "Cancel");
});
test("preview does not start a proposed plan and skipped timers stay out of the log", (t) => {
  write("chat", [
    {
      role: "assistant",
      content: "Ready",
      plan: {
        title: "Today",
        date: null,
        steps: [
          { label: "Treadmill", kind: "timer", target: 60, details: "" },
          {
            label: "Chest press",
            kind: "sets",
            target: 1,
            repsPerSet: 6,
            details: "",
          },
        ],
      },
    },
  ]);
  const ui = mount(t, App);
  ui.press("Review & edit");
  assert.equal(read("chat")[0].session, undefined);
  ui.press("Start workout");
  const dialog = skipDialog(t, ui, "Skip exercise");
  assert.match(dialog, /Chest press/);
  ui.press("Complete set");
  const [{ plan, session }] = read("chat");
  assert.ok(session.review);
  assert.deepEqual(
    summary(plan, session).map((e) => e.exercise),
    ["Chest press"],
  );
});

test("browse the Selection catalog separately from the gym workout builder", (t) => {
  const ui = mount(t, App);
  act(() => AccessibilityInfo.changed(false));
  ui.press("Technogym 3D catalog");
  ui.type("Machine or model number", "m924");
  tapControl(ui, "View M924");
  assert.equal(ui.root.root.findAllByType("VideoView").length, 1);
  assert.ok(ui.button("Brochure · PDF page 19"));
  assert.equal(ui.button("Next"), undefined);
  ui.press("Catalog");
  ui.type("Machine or model number", "");
  tapControl(ui, "View M969");
  ui.press("Next");
  tapControl(ui, "Pause");
  tapControl(ui, "Interactive 3D");
  tapControl(ui, "Hide figure");
  ui.press("Previous");
  const catalogModal = ui.root.root.findAllByType("Modal").find(m => m.props.visible);
  const close = catalogModal.findAllByType(Button).find(b => b.props.label === "Close");
  act(() => close.props.onPress());
  assert.equal(ui.root.root.findAllByType("VideoView").length, 0);
  ui.press("Build a workout");
  assert.ok(ui.button("Upper Back"));
  assert.equal(ui.button("Crossover Cables"), undefined);
});

test("flat bench swap preserves targets, drops old load and opens the machine animation", (t) => {
  const ui = workout(t, {label:"Flat dumbbell bench press",kg:18,details:"Grab two dumbbells",repsPerSet:8,target:3,restSeconds:75});
  ui.type("Weight (kg)", "20");
  ui.press("Swap exercise");
  assert.ok(ui.button("Use Chest Press"));
  assert.ok(ui.button("Brochure · PDF page 6"));
  assert.equal(ui.state().p.steps[0].kg,18);
  ui.press("Use Chest Press");
  const {p,v}=ui.state();
  const step=p.steps[0];
  assert.equal(step.label,"Chest Press (M970)");
  assert.equal(step.details,"");
  assert.equal(step.kg,undefined);
  assert.equal(v.loads.a,undefined);
  assert.deepEqual([step.id,step.target,step.repsPerSet,step.restSeconds],["a",3,8,75]);
  assert.equal(ui.root.root.findAllByType("VideoView").length,1);
  ui.press("Start set");
  assert.equal(ui.button("Swap exercise"),undefined);
  ui.type("Weight (kg)","15");
  ui.press("Complete set");
  assert.equal(ui.button("Swap exercise"),undefined);
  assert.equal(ui.log().exercise,"Chest Press (M970)");
  assert.equal(ui.log().kg,15);
});
test("editor offers guided presses, with a choice beyond the first suggestion", (t) => {
  const ui=mount(t,App);
  ui.press("Build a workout");
  ui.type("Exercise name","Flat bench");
  ui.type("Weight (kg)","25");
  ui.press("Swap exercise");
  ui.press("Next");
  ui.press("Use Chest Incline");
  ui.press("Save exercise");
  ui.press("Start workout");
  const step=read("chat",[])[0].plan.steps[0];
  assert.equal(step.label,"Chest Incline (M965)");
  assert.equal(step.kg,undefined);
  assert.equal(ui.root.root.findAllByType("VideoView").length,1);
});

test("Coach never offers a single surviving lift after dropping unavailable equipment", async (t) => {
  const ui = await signedChat(t, async () => Response.json({
    output: [{
      type: "function_call", name: "plan",
      arguments: JSON.stringify({
        mode: "create", reply: "Do both exercises",
        plan: {
          title: "Tomorrow", date: "2026-12-27",
          steps: ["Lat pulldown", "Rotary Torso"].map(label => ({
            kind: "sets", label, target: 3, repsPerSet: 10, kg: 20,
          })),
        },
      }),
    }],
  }));
  ui.send("Can you give me a workout plan for tomorrow");
  await ui.until(() => read("chat").at(-1)?.role === "assistant");
  const reply = read("chat").at(-1);
  assert.equal(reply.plan, undefined);
  assert.equal(reply.cardUnavailable, true);
  assert.equal(ui.action("Start workout"), undefined);
});

test("Coach previews mentioned machines without changing the saved conversation", (t) => {
  const messages = [
    { role: "user", content: "Shoulder press" },
    { role: "assistant", content: "Dumbbell chest press or reverse pec deck?" },
    { role: "assistant", content: "Does Power House have a Chest press, Pec deck, or Shoulder press? M970" },
  ];
  const ui = openCoach(t, messages);
  const motion = () => ui.root.root.findAllByType(Motion).map((m) => m.props.id);
  assert.deepEqual(motion(), []);
  assert.equal(ui.action("Preview Chest press"), undefined);
  act(() => ui.action("Compare 3 machines").props.onPress());
  assert.deepEqual(motion(), ["M970"]);
  ui.press("View Pec deck");
  assert.deepEqual(motion(), ["M913"]);
  ui.press("View Shoulder press");
  assert.deepEqual(motion(), ["M969"]);
  ui.press("Close preview");
  assert.deepEqual(motion(), []);
  assert.deepEqual(read("chat"), messages);
});
test("exercise pictures let the user clarify a draft or append a row without replacing live work", t => {
  const step = { id: "lat", kind: "sets", label: "Lat pulldown", target: 3, details: "" };
  const session = { date: "2026-12-20", current: "lat", done: [], sets: { lat: [{ reps: 8, kg: 20 }] } };
  const messages = [
    { role: "assistant", content: "Ready", plan: { title: "Pull", date: null, steps: [step] }, session },
    { role: "assistant", content: "Pulley (M914) or Upper Back (M946)?" },
  ];
  const ui = openCoach(t, messages);
  const preview = () => act(() => ui.action("See Pulley (M914)").props.onPress());
  ui.type("Ask Coach", "I meant");
  preview();
  ui.press("Mention in chat");
  const field = ui.root.root.findAllByType("TextInput").find(f => f.props.accessibilityLabel === "Ask Coach");
  assert.equal(field.props.value, "I meant Pulley (M914)");
  preview();
  ui.press("Add to workout");
  ui.press("Cancel");
  assert.deepEqual(read("chat"), messages);
  preview();
  ui.press("Add to workout");
  ui.press("Save exercise");
  const [updated, question] = read("chat");
  assert.deepEqual(question, messages[1]);
  assert.deepEqual(updated.session, session);
  assert.deepEqual(updated.plan.steps[0], step);
  assert.equal(updated.plan.steps[1].label, "Pulley (M914)");
  assert.equal(updated.plan.steps[1].kg, undefined);
  assert.equal(updated.plan.steps.length, 2);
});

test("preview a rotation and start it with cable work included", async t => {
  const {rotation} = await import("../catalog.ts");
  const ui = mount(t, App);
  ui.press("Build a workout");
  ui.press("Power House workouts");
  tapControl(ui, rotation[0].title);
  tapControl(ui, "How to: Cable Jungle");
  tapControl(ui, "Interactive 3D");
  assert.equal(ui.root.root.findAllByType("GLView").length,1);
  ui.press("Close");
  ui.press("Start workout");
  const steps = read("chat").find(m => m.session).plan.steps;
  assert.equal(steps.length,5);
  assert.equal(steps[3].label,"Cable Jungle (M982)");
});

test("split remaining work between machines without relabeling logged sets", t => {
  const ui = workout(t, {label:"Cable Jungle (M982)",target:4,restSeconds:75});
  ui.type("Weight (kg)","15");
  ui.press("Complete set");
  const until = ui.state().v.rest;
  ui.press("Swap remaining sets");
  ui.press("Split sets with another exercise");
  tapControl(ui,"View M970");
  ui.press("Use both exercises");
  const {p,v}=ui.state();
  assert.deepEqual(p.steps.map(s=>s.target),[1,2,1]);
  assert.equal(v.rest,until);
  assert.equal(p.steps[0].label,"Cable Jungle (M982)");
  assert.equal(ui.log().kg,15);
  assert.equal(p.steps[1].label,"Machine triceps extension");
  assert.equal(p.steps[2].label,"Chest Press (M970)");
  assert.equal(v.current,p.steps[1].id);
  assert.deepEqual(v.done,["a"]);
  assert.equal(new Set(p.steps.map(s=>s.id)).size,3);
  assert.ok(p.steps.slice(1).every(s=>s.kg===undefined && s.restSeconds===75));
});

test("long voice transcripts fold only if playback is available", (t) => {
  const content = "Keep the whole session and focus on chest and biceps. ".repeat(4);
  const ui = openCoach(t, [
    { role: "user", content, audio: ["chat-abc.wav"] },
    { role: "user", content, audio: ["chat-dead.wav"] },
  ]);
  const lines = () =>
    ui.root.root
      .findAllByType("Text")
      .filter((x) => x.props.children === content)
      .map((x) => x.props.numberOfLines);
  assert.deepEqual(lines(), [2, undefined]);
  assert.ok(ui.action("Play voice message"));
  tapControl(ui, "Show transcript");
  assert.deepEqual(lines(), [undefined, undefined]);
  tapControl(ui, "Collapse transcript");
  assert.deepEqual(lines(), [2, undefined]);
  assert.ok(!ui.root.root.findAllByType("Text").some((x) => x.props.children === "Sent"));
});

test("a terminal failure can move back into the composer without losing voice or overwriting a draft", async (t) => {
  const ui = await signedChat(t, async () => new Response("", { status: 400 }), [
    {
      role: "user",
      content: "Correct this",
      audio: ["chat-abc.wav"],
      pending: { state: "queued", id: "edit" },
    },
  ]);
  await ui.until(() => ui.action("Edit unsent message"));
  ui.type("Ask Coach", "Draft");
  tapControl(ui, "Edit unsent message");
  assert.equal(read("chat").length, 1);
  ui.type("Ask Coach", "");
  tapControl(ui, "Edit unsent message");
  assert.deepEqual(read("chat"), []);
  assert.equal(
    ui.root.root.findByProps({ accessibilityLabel: "Ask Coach" }).props.value,
    "Correct this",
  );
  assert.ok(ui.action("Play voice message"));
});

test("offline demos use Blender videos or dedicated interactive rigs", async () => {
  const { models } = await import("../catalog.ts");
  const { guides } = await import("../guides.ts");
  const { resolveMotion } = await import("../ExerciseScene.ts");
  const movies = new Set();
  for (const id of [...models, ...Object.keys(guides)]) {
    const key = resolveMotion(id) ?? id;
    for (const grip of ["horizontal", "vertical"]) {
      const clip = demoClip(id, grip);
      if (key.startsWith("Pure") || ["pureCalf", "rotaryPress", "M946"].includes(key)) {
        assert.equal(clip, undefined, id);
        continue;
      }
      const suffix = key === "M970" && grip === "vertical" ? "-vertical" : "";
      assert.equal(clip, `./assets/demos/${key}${suffix}.mp4`, id);
      movies.add(clip);
    }
  }
  for (const clip of movies) {
    const bytes = readFileSync(new URL("../" + clip, import.meta.url));
    assert.equal(bytes.toString("ascii", 4, 8), "ftyp", clip);
    assert.ok(bytes.includes("avc1") && bytes.includes("mdat"), clip);
  }
});

test("saved Upper Back plans use the corrected rowing rig, never a stale clip", t => {
  for (const label of ["Upper Back", "Upper Back (M946)", "M946 Upper Back"]) {
    const ui = workout(t, { label, target: 3 });
    const motion = ui.root.root.findByType(Motion);
    assert.equal(motion.props.id, "M946");
    assert.equal(motion.findAllByType("VideoView").length, 0);
    assert.equal(motion.findAllByType("GLView").length, 1);
    assert.equal(motion.props.compact, true);
    act(() => ui.root.unmount());
  }
});
test("keyboard dismissal creates a fresh press surface with the selected grip", t => {
  const ui = mount(t, Motion, { id: "M970", compact: true });
  const demo = ui.root.root.findAllByType("Pressable")
    .find(x => x.props.accessibilityLabel === "Exercise demonstration");
  assert.ok(demo);
  act(() => demo.props.onLongPress());
  tapControl(ui, "Vertical");
  const player = () => {
    const view = ui.root.root.findByType("VideoView").props;
    view.onLayout({ nativeEvent: { layout: { width: 320, height: 180 } } });
    return view.player;
  };
  const before = player();
  const render = hidden => act(() => ui.root.update(React.createElement(Motion, { id: "M970", compact: true, hidden })));
  render(true);
  assert.equal(ui.root.root.findAllByType("VideoView").length, 0);
  render(false);
  assert.notEqual(player(), before);
  assert.equal(player().source, "./assets/demos/M970-vertical.mp4");
});

test("a silent decoder falls back to 3D only if no frame arrives", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ui = mount(t, Motion, { id: "M970" });
  act(() => ui.root.root.findByType("VideoView").props.onFirstFrameRender());
  act(() => t.mock.timers.tick(6000));
  assert.equal(ui.root.root.findAllByType("VideoView").length, 1);
  tapControl(ui, "Vertical");
  act(() => t.mock.timers.tick(5000));
  assert.equal(ui.root.root.findAllByType("GLView").length, 1);
  assert.equal(ui.root.root.findAllByType("VideoView").length, 0);
});

test("both press clips retain speed, pause and grip through the 3D view", (t) => {
  const ui = mount(t, Motion, { id: "chest" });
  const player = () => {
    const view = ui.root.root.findByType("VideoView").props;
    view.onLayout({ nativeEvent: { layout: { width: 320, height: 180 } } });
    return view.player;
  };
  assert.equal(player().source, "./assets/demos/M970.mp4");
  assert.ok(player().playing && player().loop && player().muted);
  tapControl(ui, "Half speed");
  tapControl(ui, "Pause");
  tapControl(ui, "Vertical");
  assert.equal(player().source, "./assets/demos/M970-vertical.mp4");
  assert.equal(player().playing, false);
  assert.equal(player().playbackRate, 0.5);
  tapControl(ui, "Interactive 3D");
  assert.equal(ui.root.root.findAllByType("VideoView").length, 0);
  const selected = ui.root.root.findAllByType("Pressable")
    .find(x => x.props.accessibilityLabel === "Vertical");
  assert.equal(selected.props.accessibilityState.selected, true);
  tapControl(ui, "Horizontal");
  tapControl(ui, "Back to video");
  assert.equal(player().source, "./assets/demos/M970.mp4");
  assert.equal(player().playing, false);
  tapControl(ui, "Play");
  assert.equal(player().playing, true);
  act(() => player().statusChange({ status: "error" }));
  assert.equal(ui.root.root.findAllByType("GLView").length, 1);
  assert.equal(ui.root.root.findAllByType("VideoView").length, 0);
});

test("workout status icons keep accessible state and distinguish skipped work", t => {
  const labels = ["Done lift", "Skipped lift", "Treadmill", "Next lift"];
  const steps = labels.map((label, i) => ({
    id: String(i), label, kind: i === 2 ? "timer" : "sets", target: i === 2 ? 300 : 3, details: "",
  }));
  write("chat", [{ role: "assistant", content: "", plan: { title: "Test", steps },
    session: { current: "2", date: "2026-12-29", done: ["0", "1"], skipped: ["1"], sets: {}, timer: steps[2] } }]);
  const ui = mount(t, App);
  for (const [i, state] of ["Done", "Skipped", "Current", "Pending"].entries()) {
    const row = ui.root.root.findByProps({ accessibilityLabel: "Go to " + labels[i] });
    assert.equal(row.props.accessibilityValue.text, state);
    assert.ok(!row.findAllByType("Text").some(x => x.children.includes(state)));
    assert.ok(row.findAllByProps({ name: ["checkmark", "play-skip-forward-outline", "play", "time-outline"][i] }).length);
  }
});

test("active interval edits retain progress and update the workout schedule", (t) => {
  const timer = {
    id: "a", kind: "timer", label: "Treadmill", target: 300,
    details: "Keep your hands and feet warm. Incline 3%.",
    intervals: [{ seconds: 180, label: "Walk" }, { seconds: 120, label: "Cool down" }],
  };
  const ui = workout(t, timer, { timer: { ...timer, value: 80 } });
  const text = JSON.stringify(ui.root.toJSON());
  assert.doesNotMatch(text, /Drag to rotate|Keep your hands|How to: Treadmill/);
  assert.match(text, /Incline 3%/);
  tapControl(ui, "Edit interval 2");
  ui.type("Interval seconds", "0");
  assert.ok(ui.button("Save").disabled);
  ui.press("Cancel");
  assert.equal(ui.state().v.timer.value, 80);
  tapControl(ui, "Edit interval 2");
  ui.type("Interval instruction", "Slow walk");
  ui.type("Interval seconds", "150");
  ui.press("Save");
  const { p, v } = ui.state();
  assert.equal(v.timer.value, 110);
  assert.equal(p.steps[0].target, 330);
  assert.deepEqual(p.steps[0].intervals, v.timer.intervals);
  assert.equal(v.timer.intervals[1].label, "Slow walk");
});

test("editing a finished timer keeps it complete and records updated intervals", (t) => {
  const timer = {
    id: "a", kind: "timer", label: "Treadmill", target: 300,
    intervals: [{ seconds: 180, label: "Walk" }, { seconds: 120, label: "Cool down" }],
  };
  const ui = workout(t, timer, { timer: { ...timer, value: 0 } });
  tapControl(ui, "Edit interval 1");
  ui.type("Interval instruction", "Easy walk");
  ui.type("Interval seconds", "240");
  ui.press("Save");
  assert.equal(ui.state().v.timer.value, 0);
  ui.press("Complete exercise");
  assert.equal(ui.log().minutes, 6);
  assert.match(ui.log().notes, /240s Easy walk/);
});

test("Power House search opens both Pure Strength demos directly", async (t) => {
  const ui = mount(t, App);
  ui.press("Technogym 3D catalog");
  const { machines } = await import("../equipment.ts");
  const pictures = () => ui.root.root.findAllByType("Image").map(image => image.props.source);
  assert.deepEqual(pictures().sort(), machines.map(({id}) => "./assets/cards/" + id + ".jpg").sort());
  ui.press("Power House");
  assert.equal(pictures().length, machines.filter(item => item.guide).length);
  for (const [query, label] of [["MG5000", "MG5000"], ["plate-loaded leg press", "MG5000"], ["MG4500", "Plate-loaded calf press"], ["Pure Strength Calf", "Plate-loaded calf press"]]) {
    ui.type("Machine or model number", query);
    tapControl(ui, "View " + label);
    assert.equal(ui.root.root.findAllByType("GLView").length, 1);
    assert.equal(ui.button("Next"), undefined);
    ui.press("Catalog");
  }
});

test("reduced motion pauses compact demos and reveals video controls on double-tap or hold", t => {
  const ui = mount(t, OneUIProvider, { children: React.createElement(Motion, { id: "lat", compact: true }) });
  const playing = () => ui.root.root.findByType("VideoView").props.player.playing;
  const video = () => ui.root.root.findByProps({ accessibilityLabel: "Exercise demonstration" }).props;
  assert.equal(playing(), false);
  assert.equal(ui.button("Play"), undefined);
  assert.equal(ui.button("Half speed"), undefined);
  act(() => AccessibilityInfo.changed(false));
  assert.equal(playing(), true);
  act(() => AccessibilityInfo.changed(true));
  assert.equal(playing(), false);
  // Double-tap toggles video controls on and off.
  act(() => video().onPress());
  assert.equal(ui.button("Play"), undefined);
  act(() => video().onPress());
  assert.ok(ui.button("Play"));
  ui.press("Play");
  assert.equal(playing(), true);
  ui.press("Interactive 3D");
  ui.press("Pause");
  ui.press("Back to video");
  assert.equal(playing(), false);
  // Holding toggles video controls hidden again.
  act(() => video().onLongPress());
  assert.equal(ui.button("Play"), undefined);
});

test("navigation, forms and segmented options expose state and full touch targets", t => {
  const ui = mount(t, App);
  const controls = () => ui.root.root.findAllByType("Pressable");
  const control = label => controls().find(node => node.props.accessibilityLabel === label).props;
  function verifyTargets() {
    for (const { props } of controls()) {
      if (props.accessible === false) continue;
      const style = Object.assign({}, ...props.style({ pressed: false }).flat(Infinity));
      assert.ok(style.minHeight >= 48 && style.minWidth >= 48, props.accessibilityLabel);
      assert.ok(props.accessibilityRole);
    }
  }
  assert.equal(control("Train").accessibilityState.selected, true);
  verifyTargets();
  selectTab(ui, "Settings");
  assert.equal(control("Settings").accessibilityState.selected, true);
  assert.equal(control("Train").accessibilityState.selected, false);
  verifyTargets();
  selectTab(ui, "Train");
  ui.press("Build a workout");
  assert.equal(control("Save exercise").accessibilityState.disabled, true);
  assert.equal(control("Strength").accessibilityState.selected, true);
  ui.press("Timer");
  assert.equal(control("Timer").accessibilityState.selected, true);
  assert.equal(control("Strength").accessibilityState.selected, false);
  verifyTargets();
  for (const field of ui.root.root.findAllByType("TextInput"))
    assert.ok(field.props.accessibilityLabel);
});

test("Android back button cancels Review workout forms, steps out of subviews and returns to Train", (t) => {
  const ui = mount(t, App);
  const back = () => {
    let handled;
    act(() => {
      handled = BackHandler.press();
    });
    return handled;
  };
  // Root Train home screen delegates Back to Android.
  assert.equal(back(), false);
  // Opening Treadmill Review workout form and pressing Back cancels back to Train.
  tapControl(ui, "Treadmill");
  assert.ok(ui.button("Save workout"));
  assert.equal(back(), true);
  assert.equal(ui.button("Save workout"), undefined);
  assert.ok(ui.button("Build a workout"));
  // Opening Quick set and Setup steps back: Setup -> Quick set -> Train -> exit.
  ui.press("Open assisted pull-ups");
  ui.press("Setup");
  assert.ok(ui.button("Done"));
  assert.equal(back(), true);
  assert.equal(ui.button("Done"), undefined);
  assert.ok(ui.button("Complete set"));
  assert.equal(back(), true);
  assert.ok(ui.button("Build a workout"));
  // Non-home tabs return to Train on Back.
  selectTab(ui, "Log");
  assert.equal(back(), true);
  assert.ok(ui.button("Build a workout"));
  selectTab(ui, "Settings");
  assert.equal(back(), true);
  assert.ok(ui.button("Build a workout"));
  // Workout review with remaining sets returns to the active workout on Back.
  const activeUi = workout(t);
  activeUi.press("Review & finish");
  assert.ok(activeUi.button("Save to log"));
  assert.equal(back(), true);
  assert.equal(activeUi.button("Save to log"), undefined);
  assert.ok(activeUi.button("Complete set"));
});

test("permission nudge prompts for missing notifications, exact alarms and overlay access", async (t) => {
  globalThis.notificationRequests = 0;
  globalThis.exactAlarmRequests = 0;
  globalThis.overlayRequests = 0;
  globalThis.testAlertPermissions = { notifications: false, exactAlarms: false };
  t.after(() => {
    delete globalThis.testAlertPermissions;
  });
  const ui = mount(t, App);
  const has = (label) =>
    ui.root.root
      .findAllByType("Text")
      .some((n) => n.children.join("").includes(label));
  await act(async () => {});
  assert.ok(has("Allow workout permissions"));
  assert.ok(has("Notifications"));
  assert.ok(has("Alarms & reminders"));
  // Grant notifications via the nudge row; exact alarms still shows.
  await act(async () => tapControl(ui, "Allow Notifications"));
  assert.equal(globalThis.notificationRequests, 1);
  assert.ok(has("Permission needed"));
  assert.ok(has("Alarms & reminders"));
  // Grant exact alarms via the nudge row; banner disappears automatically.
  await act(async () => tapControl(ui, "Allow Alarms & reminders"));
  assert.equal(globalThis.exactAlarmRequests, 1);
  assert.equal(has("Permission needed"), false);
  assert.equal(has("Allow workout permissions"), false);
  // Enabling floating timer without overlay access nudges for Display over other apps and can be dismissed.
  selectTab(ui, "Settings");
  await act(async () => ui.press("Enable floating timer"));
  assert.equal(globalThis.overlayRequests, 1);
  selectTab(ui, "Train");
  await act(async () => {});
  assert.ok(has("Display over other apps"));
  tapControl(ui, "Dismiss permissions reminder");
  assert.equal(has("Display over other apps"), false);
});

test("motion telemetry records labeled workout events when enabled in Settings", async (t) => {
  globalThis.motionStarts = [];
  globalThis.motionMarks = [];
  globalThis.motionStops = 0;
  globalThis.motionRecording = false;
  const ui = mount(t, App);
  await act(async () => {});
  selectTab(ui, "Settings");
  await act(async () => ui.press("Enable motion recording"));
  assert.equal(read("motionRecording", false), true);
  // Start a workout and verify start_set and complete_set events are stamped.
  const w = workout(t);
  await act(async () => {});
  w.press("Start set");
  w.press("Complete set");
  const events = globalThis.motionMarks.map((m) => m.ev);
  assert.ok(events.includes("start_set"), events.join(","));
  assert.ok(events.includes("complete_set"), events.join(","));
  selectTab(ui, "Settings");
  await act(async () => ui.press("Stop motion recording"));
  assert.equal(read("motionRecording", true), false);
});
