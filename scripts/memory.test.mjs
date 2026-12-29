import { decodeCoach } from "./coach-wire.mjs";
﻿import { freshChat, trackerReadings, withReply, coach } from "../training.ts";
import test from "node:test";
import assert from "node:assert/strict";

test("fresh chat removes previous requests and captions but preserves a live workout", () => {
  const old = [
    { role: "user", content: "private" },
    { role: "assistant", content: "old caption", plan: { title: "old" } },
  ];
  assert.deepEqual(freshChat(old), []);
  const live = {
    role: "assistant",
    content: "private",
    plan: { title: "Gym" },
    session: {
      current: "curl",
      sets: { curl: [{ kg: 20, reps: 3 }] },
      rest: 1234,
    },
  };
  const next = freshChat([...old, live]);
  assert.equal(next.length, 1);
  assert.deepEqual(next[0].session, live.session);
  assert.deepEqual(next[0].plan, live.plan);
  assert.ok(!JSON.stringify(next).includes("private"));
});
test("Coach can propose but cannot approve a memory, including across new chats", async () => {
  const saved = ["Short sessions"];
  const messages = [{ role: "user", content: "Remember I like curls" }];
  const reply = await coach(
    "token",
    messages,
    [],
    "",
    async (_, options) => {
      const request = decodeCoach(options);
      assert.deepEqual(
        JSON.parse(request.input[0].content).savedPreferences,
        saved,
      );
      return Response.json({
        output: [
          {
            type: "function_call",
            name: "propose_memory",
            arguments: JSON.stringify({ note: "Likes curls" }),
          },
        ],
      });
    },
    undefined,
    saved,
  );
  assert.equal(reply.proposedMemory, "Likes curls");
  const chat = withReply(messages, reply);
  assert.equal(chat.at(-1).proposedMemory, undefined);
  assert.deepEqual(freshChat(chat), []);
  assert.deepEqual(saved, ["Short sessions"]);
});
test("review shows actual readings, excluding untouched targets", () => {
  const messages = [
    { kind: "sets", label: "Press", value: 2, target: 5, setReps: [5, 4] },
    { kind: "counter", label: "Curls", value: 3, target: null },
    { kind: "sets", label: "Pull-ups", target: 5 },
    { kind: "timer", label: "Walk", target: 1800 },
  ].map((widget) => ({ widget }));
  assert.deepEqual(trackerReadings(messages), [
    "Press — 2 sets (5, 4 reps)",
    "Curls — 3 reps",
  ]);
});

import { prepareCoach, workoutHistory } from "../coachContext.ts";

test("a new plan retrieves distinct older machine loads without saving log data", async () => {
  const lift = (exercise, kg) => ({data: {
    kind: "strength", date: "2026-12-01", exercise, sets: [8], kg, assisted: false, notes: "private",
  }});
  const rows = [...Array(20).fill(lift("Chest press", 20)), lift("Leg press", 40)];
  const prepare = async (url, init) => {
    assert.ok(url.endsWith("/v1/responses"));
    const body = JSON.parse(init.body);
    assert.equal(body.tools[0].name, "workout_history");
    assert.ok(!body.input.includes("Chest press"));
    return Response.json({output: [{type: "function_call", name: "workout_history",
      arguments: JSON.stringify({scope: "plan", before: null, exercises: [], updates: [
        {topic: "goals", value: "Build strength", evidence: "build strength"},
        {topic: "preferences", value: "20 kg", evidence: "20 kg"},
        {topic: "schedule", value: "Weekends", evidence: "imaginary"},
      ]})}]});
  };
  const result = await prepareCoach("token", [{role:"user", content:"I want to build strength. Last time I did 20 kg."}], rows, {}, prepare);
  assert.deepEqual(result.notes, {goals: "Build strength"});
  assert.deepEqual(result.history.map(x => x.kg), [20, 40]);
  assert.ok(!JSON.stringify(result.history).includes("private"));
  const next = await prepareCoach("token", [{role:"user", content:"Hi"}], rows, result.notes, async () => Response.json({output:[]}));
  assert.deepEqual(next.notes, result.notes);
  assert.equal(next.history, undefined);
  assert.deepEqual(workoutHistory(rows, {scope:"none"}), []);
  assert.deepEqual(workoutHistory(rows, {scope:"specific", exercises:["leg press"]}).map(x => x.kg), [40]);
});
