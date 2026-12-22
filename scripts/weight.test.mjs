import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import ts from "typescript";
import React from "react";
import { create, act } from "react-test-renderer";
import assert from "node:assert/strict";
import test from "node:test";
import { summary, entry, backup } from "../training.ts";

// Render the real screens and input handlers. Replace only native boundaries.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const mocks = {
  "./photos.ts": "export const photos=new Proxy({}, {get:()=>[1,2]})",
  "expo-gl": "export const GLView='GLView'",
  "react-native": `export const Image="Image", Linking={}, Keyboard={addListener:()=>({remove(){}})}, PanResponder={create:()=>({panHandlers:{}})}, View="View", Text="Text", TextInput="TextInput", ScrollView="ScrollView", Modal="Modal", KeyboardAvoidingView="KeyboardAvoidingView", StatusBar="StatusBar", Vibration={}, Pressable="Pressable",
    StyleSheet={create:s=>s}, Alert={alert(){}};`,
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
  "expo-crypto": "export {randomUUID} from 'node:crypto'",
  "expo-document-picker": "export function getDocumentAsync(){}",
  "expo-sharing": "export function shareAsync(){}",
  "expo-file-system": "export const File=null, Paths={}",
  "./alerts":
    "export function syncAlert() {} export function openAlertSettings(){} export function enablePreciseTiming(){}",
  "./sign-in":
    "export function useSignedIn(){return false} export function signIn(){}",
  "expo-secure-store": "export async function deleteItemAsync(){}",
  "react-native-safe-area-context":
    'export const SafeAreaProvider="SafeAreaProvider", SafeAreaView="SafeAreaView"',
  "@expo/vector-icons/Ionicons": "export default function Icon(){return null}",
};
const hooks = registerHooks({
  resolve(name, ctx, next) {
    if (Object.hasOwn(mocks, name))
      return {
        shortCircuit: true,
        url: "data:text/javascript," + encodeURIComponent(mocks[name]),
      };
    if (["./training", "./store", "./kestrel"].includes(name)) name += ".ts";
    if (
      [
        "./ui",
        "./CoachChat",
        "./Workout",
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
const { Tracker, clearTracker } = await import("../Tracker.tsx");
const { Editor } = await import("../Editor.tsx");
const { Button } = await import("../ui.tsx");
const { PlanCard } = await import("../CoachChat.tsx");
const { read, write, list, saveWorkout } = await import("../store.ts");
const { db } = await import("expo-sqlite");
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
function workout(t, step = {}) {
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
  const v = { current: "a", date: "2026-12-22", done: [], sets: {} };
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
  ui.press("End rest");
  ui.press("Complete set");
  ui.press("Finish early");
  assert.equal(result.kg, null);
  assert.match(result.notes, /25 kg.*15 kg/);
});

test("rest edits persist through a reload and preserve completed sets", (t) => {
  const w = workout(t);
  w.press("Use suggested 25 kg");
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
  w.type("Weight (kg)", "");
  w.press("Complete set");
  const { p, v } = w.state();
  assert.equal(summary(p, v)[0].kg, null);
  assert.doesNotMatch(w.log().notes, /25 kg/);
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
  ui.press("Pull-ups");
  ui.type("Assistance (kg)", "7.5");
  ui.press("Complete set");
  ui.press("Press");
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
  w.press("Ask Coach");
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
test("a resumed long set prompts once and carries its reason to Log", (t) => {
  const started = Date.now() - 125000;
  write("chat", [
    {
      role: "assistant",
      content: "Ready",
      plan: {
        title: "Strength",
        date: null,
        steps: [
          {
            id: "a",
            label: "Press",
            kind: "sets",
            target: 1,
            details: "",
            repsPerSet: 6,
            kg: 25,
          },
        ],
      },
      session: {
        current: "a",
        sets: {},
        done: [],
        date: "2026-12-22",
        pace: { a: { started, history: [] } },
      },
    },
  ]);
  const ui = mount(t, App);
  ui.type(
    "What made this set take longer? (optional)",
    "Waiting for equipment",
  );
  ui.press("Complete set");
  ui.press("Save to log");
  const [{ data }] = list();
  assert.equal(data.kg, null);
  assert.equal(data.efforts[0].started, started);
  assert.equal(data.efforts[0].reason, "Waiting for equipment");
});
function openCoach(t, messages = []) {
  write("chat", messages);
  const ui = mount(t, App);
  const tab = ui.root.root
    .findAllByType("Pressable")
    .find(
      (p) =>
        p.props.accessibilityRole === "tab" &&
        p.findByType("Text").children[0] === "Coach",
    );
  act(() => tab.props.onPress());
  const action = (label) =>
    ui.root.root
      .findAllByType("Pressable")
      .find((p) => p.props.accessibilityLabel === label);
  return { ...ui, action };
}

test("Coach starter fills the composer without sending or storing a message", (t) => {
  const { root, action } = openCoach(t);
  const prompt = "Plan a strength workout";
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
  ui.press("Resume");
  assert.ok(ui.button("Complete set"));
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
  const w = workout(t, { target: 2, label: "Rope pushdown" });
  tapControl(w, "How to: Rope pushdown");
  w.press("View in 3D");
  tapControl(w, "Pause");
  tapControl(w, "Reset view");
  w.press("Close");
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
  for (const id of guideIds) {
    assert.equal(identifyGuide(guides[id][0]), id);
    assert.match(guides[id][3], /^[A-Za-z0-9_-]{11}$/);
  }
  assert.equal(identifyGuide("Tricep pushdown (rope)"), "ropePushdown");
  assert.equal(identifyGuide("Pull-ups", true), "pullup");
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
  assert.equal(identifyGuide("Cable curl"), "curl");
  assert.equal(
    identifyGuide("Standing cable leg curl", false, "legCurl"),
    undefined,
  );
  assert.equal(
    identifyGuide("Plate-loaded leg press", false, "legPress"),
    undefined,
  );
  assert.equal(identifyGuide("Horizontal leg press"), "legPress");
  const sources = readFileSync(
    new URL("../photos.ts", import.meta.url),
    "utf8",
  );
  const files = [...sources.matchAll(/require\("(.+?\.(?:jpg|png))"\)/g)];
  assert.equal(files.length, guideIds.length * 2);
  for (const [, file] of files)
    assert.equal(
      readFileSync(new URL("../" + file, import.meta.url)).readUInt16BE(),
      file.endsWith(".png") ? 0x8950 : 0xffd8,
    );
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
      for (const control of [
        "Pause",
        "Hide figure",
        "Reset view",
        "Show figure",
        "Play",
      ])
        tapControl(w, control);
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
      tapControl(w, "Pause");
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
  ["Leg press", "GLView"],
  ["Chest press", "Image"],
  ["Custom exercise", null],
  ["Cable curl", "GLView"],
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
        ui.root.root.findAllByType(visual || "GLView").length ===
          (visual === "Image" ? 3 : visual ? 1 : 0),
      );
      if (visual === "GLView") tapControl(ui, "Hide figure");
      ui.press("Use suggested 30 kg");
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
