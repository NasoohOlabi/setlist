import { decodeCoach } from "./coach-wire.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { workoutModel } from "../catalog.ts";
import {
  identify,
  completeSet,
  summary,
  withReply,
  advance,
  entry,
  coach,
} from "../training.ts";
const p = identify({
  title: "Gym",
  date: null,
  steps: [
    {
      kind: "sets",
      label: "Chest press",
      kg: 50,
      target: 5,
      repsPerSet: 5,
      details: "",
    },
    { kind: "counter", label: "Curls", target: null, details: "" },
  ],
});
const v = { current: p.steps[0].id, date: "2026-12-20", done: [], sets: {} };
test("changing weight during rest preserves each set, advances and logs only completed work", () => {
  let s = completeSet(p, { ...v, loads: { [v.current]: 50 } }, 5, 1000);
  assert.equal(s.rest, 61000);
  const edited = withReply(
    [{ role: "assistant", content: "", session: s, plan: p }],
    {
      replaces: 0,
      content: "",
      plan: { ...p, steps: [{ ...p.steps[0], kg: 40 }, p.steps[1]] },
    },
  ).at(-1);
  assert.equal(edited.session.rest, 61000);
  assert.equal(edited.session.loads[v.current], 50);
  s = { ...edited.session, loads: { [v.current]: 40 } };
  for (let i = 0; i < 4; i++) s = completeSet(edited.plan, s, 5);
  assert.equal(s.current, p.steps[1].id);
  assert.equal(s.rest, undefined);
  const log = summary(edited.plan, s);
  assert.equal(log.length, 1);
  assert.match(entry.parse(log[0]).notes, /50 kg.*40 kg/);
  s = completeSet(edited.plan, s, 3);
  assert.ok(s.review);
  assert.equal(summary(p, s).length, 2);
});
test("an older oversized prescription stops at the journal limit", () => {
  const plan = { ...p, steps: [{ ...p.steps[0], target: 101 }] };
  let session = v;
  for (let i = 0; i < 100; i++) session = completeSet(plan, session, 5);
  assert.equal(session.review, true);
  assert.equal(entry.parse(summary(plan, session)[0]).sets.length, 100);
});

test("a live plan stays within the ten-message Coach budget", async () => {
  const history = [
    { role: "assistant", content: "Active", plan: p, session: v },
    ...Array.from({ length: 28 }, (_, i) => ({ role: "user", content: "private-" + i })),
  ];
  await coach("token", history, [], "", async (_, options) => {
    const body = decodeCoach(options);
    assert.equal(body.input.length, 11);
    assert.match(body.input[1].content, /activePlan/);
    assert.deepEqual(body.input.slice(2).map((m) => m.content), history.slice(-9).map((m) => m.content));
    assert.doesNotMatch(body.input[0].content, /private-/);
    return Response.json({ output: [{ type: "message", content: [{ text: "Ready" }] }] });
  });
});

test("improvisation keeps completed exercises and keeps workout edits on the live plan", async () => {
  const s = advance(p, v);
  const messages = [
    { role: "assistant", content: "", plan: p, session: s },
    { role: "user", content: "5x5 Upper Back 30kg with timer" },
  ];
  const reply = await coach("token", messages, [], "", async (_, options) => {
    const req = decodeCoach(options);
    assert.equal(req.live, true);
    assert.equal(JSON.parse(req.input[0].content).session.current, s.current);
    return Response.json({
      output: [
        {
          type: "function_call",
          name: "plan",
          arguments: JSON.stringify({
            mode: "revise",
            focusId: "back",
            plan: {
              ...p,
              steps: [
                {
                  id: "back",
                  kind: "sets",
                  label: "Upper Back",
                  target: 5,
                  repsPerSet: 5,
                  kg: 30,
                  restSeconds: 60,
                },
              ],
            },
          }),
        },
      ],
    });
  });
  const result = withReply(messages, reply).at(-1);
  assert.equal(result.session.current, "back");
  assert.equal(result.plan.steps.length, 3);
  assert.equal(completeSet(result.plan, result.session, 5, 0).rest, 60000);
});

test("reusing a live ID cannot relabel a completed set or transfer its weight", () => {
  const session = completeSet(p, { ...v, loads: { [v.current]: 25 } }, 9, 1000);
  const updated = withReply([{ role: "assistant", content: "", session, plan: p }], {
    replaces: 0,
    content: "",
    plan: { ...p, steps: [{ ...p.steps[0], label: "Arm Curl (M992)", kg: 10 }] },
  }).at(-1);
  const curl = updated.plan.steps.find((x) => x.label === "Arm Curl (M992)");
  assert.notEqual(curl.id, v.current);
  assert.equal(updated.session.loads[curl.id], undefined);
  const [logged] = summary(updated.plan, updated.session);
  assert.equal(logged.exercise, "Chest press");
  assert.equal(logged.kg, 25);
  assert.deepEqual(logged.sets, [9]);
});

test("a misplaced ID cannot strand a tracked lift or duplicate it on restore", () => {
  const first = p.steps[0];
  const other = { ...first, label: "Upper Back", id: "back" };
  const plan = { ...p, steps: [first, other] };
  const session = { ...v, sets: { [first.id]: [{ kg: 22, reps: 6 }] } };
  const updated = withReply([{ role: "assistant", content: "", plan, session }], {
    replaces: 0, content: "Updated",
    plan: { ...p, steps: [{ ...other, id: first.id }, { ...first, id: other.id }] },
  }).at(-1);
  assert.deepEqual(updated.plan.steps.map(s => s.id), [other.id, first.id]);
  assert.deepEqual(updated.session.sets, session.sets);
  assert.equal(updated.content, "Updated");
});

test("collapsing equivalent lifts keeps the completed copy and its load", () => {
  const unused = { ...p.steps[0], id: "spare", label: "Horizontal leg press" };
  const logged = { ...unused, id: "logged", label: "Leg Press (M951)" };
  const plan = { ...p, steps: [unused, logged, p.steps[1]] };
  const session = { ...v, current: p.steps[1].id, done: [logged.id],
    sets: { logged: [{ kg: 42, reps: 8 }] } };
  const updated = withReply([{ role: "assistant", content: "", plan, session }], {
    replaces: 0, content: "Updated", plan: { ...p, steps: [unused, p.steps[1]] },
  }).at(-1);
  assert.deepEqual(updated.plan.steps.map(s => s.id), [logged.id, p.steps[1].id]);
  assert.equal(updated.plan.steps[0].label, logged.label);
  assert.equal(summary(updated.plan, updated.session)[0].kg, 42);
  assert.deepEqual(identify(plan, plan, session), plan);
  assert.equal(workoutModel("M951 Horizontal leg press"), "M951");
  assert.equal(workoutModel("Horizontal leg press (M990)"), undefined);
});

test("the reply reports when an omitted tracked step had to be retained", () => {
  const result = withReply([{ role: "assistant", content: "", plan: p, session: v }], {
    replaces: 0, content: "Removed", plan: { ...p, steps: [p.steps[1]] },
  }).at(-1);
  assert.match(result.content, /kept.*Chest press/);
  assert.doesNotMatch(result.content, /Removed/);
});

test("a text-only claim cannot confirm a live workout edit", async () => {
  const messages = [
    { role: "assistant", content: "", plan: p, session: v },
    { role: "user", content: "Swap my second exercise" },
  ];
  const answer = text => coach("fixture", messages, [], "", async () => Response.json({
    output: [{ type: "message", content: [{ text }] }],
  }));
  assert.match((await answer("I've replaced the second exercise.")).content, /unchanged/);
  assert.equal((await answer("Which machine?")).content, "Which machine?");
});

test("a loaded counter also gets a new identity on a different machine", () => {
  const prior = { ...p, steps: [{ ...p.steps[0], kind: "counter", target: 10 }] };
  const changed = identify({ ...p, steps: [{ ...prior.steps[0], label: "Arm curl" }] }, prior);
  assert.notEqual(changed.steps[0].id, prior.steps[0].id);
});

test("a new step cannot steal a later explicit ID or orphaned session data", () => {
  const first = p.steps[0];
  const revised = identify({
    ...p, steps: [{...first, id:undefined}, first, {...first, id:"retired", label:"Arm curl"}],
  }, p, {...v, loads:{retired:15}});
  assert.notEqual(revised.steps[0].id, first.id);
  assert.equal(revised.steps[1].id, first.id);
  assert.notEqual(revised.steps[2].id,"retired");
});
test("reported treadmill warm-up stays completed when Coach returns only remaining work", async () => {
  const walk = { kind: "timer", label: "Treadmill", target: 300, details: "" };
  const plan = identify({ ...p, steps: [walk, p.steps[0], { ...walk, target: 900 }] });
  const messages = [
    { role: "assistant", content: "", plan, session: { ...v, current: plan.steps[0].id } },
    { role: "user", content: "I've already done 5mins treadmill on 5.5kmh\nI won't do anything less than 5kmh" },
  ];
  const reply = await coach("token", messages, [], "", async () => Response.json({
    output: [{ type: "function_call", name: "plan", arguments: JSON.stringify({
      mode: "create", plan: { ...plan, steps: [plan.steps[1], { ...walk, target: 900 }] },
    }) }],
  }));
  const history = withReply(messages, reply);
  assert.equal(history.filter(m => m.plan).length, 1);
  const updated = history.at(-1);
  assert.equal(updated.session.current, plan.steps[1].id);
  assert.deepEqual(updated.session.done, [plan.steps[0].id]);
  assert.equal(summary(updated.plan, updated.session)[0].minutes, 5);
  assert.equal(advance(updated.plan, updated.session).current, plan.steps[2].id);
});

test("omitting a timer alone never completes it or interrupts a running timer", () => {
  const walk = { id: "warm", kind: "timer", label: "Treadmill", target: 300, details: "" };
  const plan = { ...p, steps: [walk, ...p.steps] };
  const session = { ...v, current: walk.id };
  const edit = { content: "", replaces: 0, plan: p };
  const revise = (content, live = session, reply = edit) => withReply([
    { role: "assistant", content: "", plan, session: live },
    { role: "user", content },
  ], reply).at(-1).session;
  for (const text of ["Skip treadmill", "I haven't done 5mins treadmill", "I did 2 min treadmill",
    "I did 5 min cycling", "Should I do 5 min treadmill?", "I did 5 min treadmill yesterday"])
    assert.deepEqual(revise(text), session);
  const running = { ...session, timer: { target: 300, until: 123 } };
  assert.deepEqual(revise("I did 5 min treadmill", running, { ...edit, completedId: walk.id }), running);
  const result = revise("Warm-up complete", session, { ...edit, plan, completedId: walk.id });
  assert.deepEqual(result.done, [walk.id]);
  assert.equal(result.current, p.steps[0].id);
});
