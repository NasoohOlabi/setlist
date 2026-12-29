import { coachTools } from "./coach-tools.mjs";
import { decodeCoach } from "./coach-wire.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  coach,
  coachErrorMessage,
  intervalAlerts,
  intervalRows,
  syncChatTimers,
  widgetContext,
  widgetValue,
  withReply,
} from "../training.ts";

const intervals = ["5.5", "6.0", "6.5", "7.0", "6.0"].map((speed) => ({
  seconds: 600,
  label: speed + " km/h",
}));
const run = { kind: "timer", label: "Treadmill", target: 3000, intervals };
const sets = {
  kind: "sets",
  label: "Lat pulldown",
  target: 5,
  repsPerSet: 5,
  details: "25 kg assistance",
};
const plan = {
  date: "2026-12-20",
  title: "Run and pull-ups",
  steps: [{ ...run, details: "0–1% incline" }, sets],
};
const respond = (name, args) =>
  Response.json({
    output: [{ type: "function_call", name, arguments: JSON.stringify(args) }],
  });

test("Coach revises a prose treadmill item into a single trackable schedule", async () => {
  const old = {
    ...plan,
    steps: [
      {
        kind: "timer",
        label: "Treadmill",
        target: 3000,
        details: "Start at 5.5 km/h for 10 minutes, then change speeds.",
      },
      sets,
    ],
  };
  const history = [
    { role: "assistant", content: "Ready", plan: old },
    { role: "user", content: "Can you plan the speeds during the treadmill" },
  ];
  const reply = await coach("fake", history, [], "", async (_, init) => {
    const body = decodeCoach(init);
    const tool = (name) =>
      coachTools.find((t) => t.name === name).parameters.properties;
    assert.ok(tool("plan").plan.properties.steps.items.properties.intervals);
    assert.ok(tool("widget").intervals);
    assert.match(body.input[1].content, /5.5 km/);
    return respond("plan", { mode: "revise", plan });
  });
  const updated = withReply(history, reply);
  assert.equal(updated[0].plan, undefined);
  assert.deepEqual(updated.at(-1).plan, plan);
  const timer = JSON.parse(JSON.stringify(reply.plan.steps[0]));
  assert.equal(widgetValue(timer), 3000);
  assert.equal(widgetContext(timer).currentInterval, undefined);
  const paused = { ...timer, value: 2350 };
  const result = await coach(
    "fake",
    [...updated, { role: "assistant", content: "Treadmill", widget: paused }],
    [],
    "",
    async (_, init) => {
      const body = decodeCoach(init);
      assert.ok(body.input.at(-2).content.includes(JSON.stringify(intervals)));
      assert.ok(
        body.input
          .at(-1)
          .content.includes(
            JSON.stringify({ label: "6.0 km/h", secondsLeft: 550 }),
          ),
      );
      return respond("widget", { ...run, value: 1, until: 123 });
    },
  );
  assert.deepEqual(result.widget, run);
});

test("intervals follow the persisted deadline at exact boundaries, on pause and on completion", () => {
  const active = { ...run, until: 3000000 };
  const rows = (at) => intervalRows(intervals, widgetValue(active, at));
  assert.deepEqual(
    rows(0).map((r) => [r.start, r.end]),
    [
      [0, 600],
      [600, 1200],
      [1200, 1800],
      [1800, 2400],
      [2400, 3000],
    ],
  );
  assert.equal(rows(599999)[0].left, 1);
  assert.equal(rows(600000)[0].completed, true);
  assert.equal(rows(600000)[1].left, 600);
  assert.equal(rows(1999000)[3].left, 401);
  assert.ok(rows(3000000).every((r) => r.completed && r.left === undefined));
  assert.ok(
    intervalRows(intervals).every((r) => !r.completed && r.left === undefined),
  );
  assert.deepEqual(widgetContext({ ...run, value: 1200 }).currentInterval, {
    label: "7.0 km/h",
    secondsLeft: 600,
  });
});

test("cue times follow the deadline and pause or clear cancels the same timer's cues", () => {
  const phases = [
    { label: "Easy", seconds: 30 },
    { label: "Fast", seconds: 60 },
    { label: "Slow", seconds: 10 },
  ];
  assert.deepEqual(intervalAlerts(phases, 110000), [
    { label: "Fast", at: 40000 },
    { label: "Slow", at: 100000 },
  ]);
  const card = (until) => [
    { role: "assistant", content: "Run", widget: { ...run, until } },
  ];
  const events = [];
  const sync = (...event) => events.push(event);
  syncChatTimers(card(), card(3000000), sync);
  syncChatTimers(card(3000000), card(3000000), sync);
  syncChatTimers(card(3000000), card(), sync);
  syncChatTimers(card(), card(3150000), sync);
  syncChatTimers(card(3150000), [], sync);
  assert.deepEqual(
    events,
    [3000000, undefined, 3150000, undefined].map((until) => [
      "coach-0",
      "Treadmill",
      until,
      intervals,
    ]),
  );
});

test("editing a running timer replaces cues even with the same deadline", () => {
  const card = (phases) => [
    { widget: { ...run, intervals: phases, until: 3000000 } },
  ];
  const edited = [
    { label: "5 km/h easy walk", seconds: 120 },
    { label: "5.5 km/h brisk walk", seconds: 2880 },
  ];
  const events = [];
  const sync = (...event) => events.push(event);
  syncChatTimers(card(intervals), card(edited), sync);
  syncChatTimers(card(edited), card(structuredClone(edited)), sync);
  syncChatTimers(card(edited), card(undefined), sync);
  assert.deepEqual(events, [
    ["coach-0", "Treadmill", 3000000, edited],
    ["coach-0", "Treadmill", 3000000],
  ]);
});

test("bad intervals never reach a plan card or standalone timer", async () => {
  for (const bad of [
    { ...run, target: 2999 },
    { ...run, kind: "sets" },
    { ...run, intervals: [] },
    {
      ...run,
      intervals: [
        { label: "Warm-up", seconds: 0 },
        { label: "Walk", seconds: 3000 },
      ],
    },
    {
      ...run,
      intervals: [
        { label: "", seconds: 1500 },
        { label: "Walk", seconds: 1500 },
      ],
    },
  ]) {
    for (const [name, args] of [
      ["widget", bad],
      ["plan", { mode: "create", plan: { ...plan, steps: [bad] } }],
    ]) {
      await assert.rejects(
        coach("fake", [], [], "", async () => respond(name, args)),
        (error) => {
          assert.match(coachErrorMessage(error), /invalid interval schedule/);
          return true;
        },
      );
    }
  }
});

test("strength cards accept empty interval placeholders", async () => {
  for (const intervals of [null, []]) {
    const step = { ...sets, intervals };
    const reply = await coach("fake", [], [], "", async () =>
      respond("plan", { mode: "create", plan: { ...plan, steps: [step] } }),
    );
    assert.deepEqual(reply.plan.steps, [sets]);
    const card = await coach("fake", [], [], "", async () =>
      respond("widget", step),
    );
    assert.equal(card.widget.intervals, undefined);
  }
});
