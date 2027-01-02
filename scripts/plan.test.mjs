import { decodeCoach } from "./coach-wire.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  activeLoad,
  coach,
  coachErrorMessage,
  completeBatch,
  syncChatTimers,
  widgetContext,
  withReply,
} from "../training.ts";
import { prepareCoach } from "../coachContext.ts";

const walk = { kind: "timer", label: "Walk", target: 1800, details: "Brisk" };
const pulldown = {
  kind: "sets",
  label: "Lat pulldown",
  target: 5,
  repsPerSet: 5,
  details: "25 kg, 60s rest",
};
const plan = {
  title: "Walk and pull",
  date: "2026-12-20",
  steps: [walk, pulldown],
};
const user = (content) => ({ role: "user", content });
function callPlan(mode, plan, inspect = () => {}) {
  return async (_, init) => {
    const body = decodeCoach(init);
    inspect(body);
    return Response.json({
      output: [
        { type: "message", content: [{ text: "Preview" }] },
        {
          type: "function_call",
          name: "plan",
          arguments: JSON.stringify({ mode, plan, reply: "Ready" }),
        },
      ],
    });
  };
}

test("weight requests recover a missing revision and update only editable planned kg", async () => {
  const press = { ...pulldown, id: "press", label: "Horizontal leg press", kg: 0, details: "" };
  const card = { ...plan, steps: [
    press, { ...pulldown, id: "pull", kg: 25 }, { ...walk, id: "walk" },
    { ...press, id: "curl", label: "Arm Curl (M992)" },
    { ...press, id: "back", label: "Upper Back" },
  ] };
  const session = { current: "press", done: ["pull"], sets: { pull: [{ reps: 5, kg: 25 }] }, loads: { curl: 10 } };
  const rows = Array(14).fill({ data: {
    kind: "strength", exercise: "Arm Curl", kg: 10, sets: [8], assisted: false,
  } });
  rows.push({ data: { ...rows[0].data, exercise: press.label, kg: 15 } });
  for (const [content, index] of [
    ["Please suggest weights to the exercises", 0],
    ["You plan says to use 0kg", 0],
    ["Suggest starting weights for my exercises", undefined],
  ]) {
    const messages = [{ role: "assistant", content: "Ready", plan: card, session },
      { ...user(content), pending: { id: "edit", state: "sending", editIndex: index } }];
    const { history } = await prepareCoach("fake", messages, rows, {}, assert.fail);
    const calls = [];
    const reply = await coach("fake", messages, rows, "", async (_, init) => {
      calls.push(decodeCoach(init));
      if (calls.length === 1)
        return Response.json({ output: [{ type: "message", content: [{ text: "Try 15 kg." }] }] });
      return callPlan("revise", { ...card, steps: card.steps.map(s => ({ ...s, kg: 15 })) })(_, init);
    }, index, [], undefined, undefined, {}, history);
    const result = JSON.parse(JSON.stringify(completeBatch(messages, messages, reply).messages.at(-1)));
    assert.equal(result.plan?.steps[0].kg, 15, result.content);
    assert.deepEqual(result.plan.steps.slice(1, 4), card.steps.slice(1, 4));
    assert.equal(result.plan.steps[4].kg, 15);
    assert.deepEqual(result.session, session);
    assert.equal(activeLoad(result.plan.steps[0], result.session.loads), 15);
    assert.equal(calls.length, 2);
    assert.notDeepEqual(calls[0], calls[1]);
    const context = JSON.parse(calls[0].input[0].content);
    assert.match(context.trainingGuidance, /step\.kg/);
    assert.doesNotMatch(context.trainingGuidance, /Identify a movement in text/);
    assert.ok(context.workoutHistory.some(row => row.exercise === press.label && row.kg === 15));
  }
});

test("a started set and an explicitly cleared load survive a weight suggestion", async () => {
  const steps = ["press", "clear", "next"].map(id => ({ ...pulldown, id, kg: 0, details: "" }));
  const session = { current: "press", sets: {}, done: [], loads: { clear: null },
    pace: { press: { started: 100, history: [] } } };
  const messages = [{ role: "assistant", content: "Ready", plan: { ...plan, steps }, session },
    user("Suggest weights")];
  const reply = await coach("fake", messages, [], "", async () => Response.json({
    output: [
      { type: "function_call", name: "widget", arguments: "{}" },
      { type: "function_call", name: "plan", arguments: JSON.stringify({
        mode: "revise", plan: { ...plan, steps: steps.map(step => ({ ...step, kg: 20 })) },
      }) },
    ],
  }));
  assert.deepEqual(reply.plan.steps.map(step => step.kg), [0, 0, 20]);
});

test("a valid first weight suggestion targets the selected card without replacing its other fields", async () => {
  const selected = { ...plan, steps: [walk, { ...pulldown, details: "" }] };
  const other = { ...plan, title: "Later workout" };
  const messages = [
    { role: "assistant", content: "First", plan: selected },
    { role: "assistant", content: "Second", plan: other },
    user("اقترح أوزان للتمارين"),
  ];
  let calls = 0;
  const suggestion = { ...plan, steps: [{ ...pulldown, target: 4, kg: 22.5 }, walk] };
  const reply = await coach("fake", messages, [], "", callPlan("revise", suggestion, () => calls++), 0);
  assert.equal(calls, 1);
  const updated = withReply(messages, reply);
  assert.deepEqual(updated.at(-1).plan, { ...selected, steps: [walk, { ...selected.steps[1], kg: 22.5 }] });
  assert.equal(updated[1].plan, other);
});

test("weight review is bounded and never treats prose as a prescription", async () => {
  const card = { ...plan, steps: [{ ...pulldown, kg: 0 }] };
  const messages = [{ role: "assistant", content: "Ready", plan: card }];
  let calls = 0;
  const prose = async () => {
    calls++;
    return Response.json({ output: [{ type: "message", content: [{ text: "I set it to 50 kg." }] }] });
  };
  const result = await coach("fake", [...messages, user("Suggest weights")], [], "", prose, 0);
  assert.equal(calls, 2);
  assert.equal(result.plan, undefined);
  assert.match(result.content, /unchanged/);
  const question = await coach("fake", [...messages, user("Why does it say 0 kg?")], [], "", prose);
  assert.equal(calls, 3);
  assert.equal(question.plan, undefined);
});

test("Coach limits strength sets without shortening timers", async () => {
  const request = (target) => coach("fake", [user("Plan")], [], "", callPlan("create", {
    ...plan, steps: [walk, { ...pulldown, target }],
  }));
  assert.deepEqual((await request(100)).plan.steps.map((s) => s.target), [1800, 100]);
  const invalid = await request(101);
  assert.equal(invalid.cardUnavailable, true);
  assert.equal(invalid.plan, undefined);
});

test("a comment revises the card without logging a workout or touching a running timer", async () => {
  const messages = [user("Can you plan my workout for tomorrow?")];
  const reply = await coach(
    "fake",
    messages,
    [],
    "",
    callPlan("create", {
      ...plan,
      steps: [{ ...walk, until: 123, value: 55, finished: true }, pulldown],
    }),
  );
  assert.equal(reply.draft, undefined);
  assert.deepEqual(reply.plan, plan);
  const timer = reply.plan.steps[0];
  assert.equal(widgetContext(timer).status, "idle");
  assert.equal(widgetContext(reply.plan.steps[1]).details, pulldown.details);
  const history = JSON.parse(JSON.stringify(withReply(messages, reply)));
  history.push(
    { role: "assistant", content: "Walk", widget: { ...timer, until: 123 } },
    user("Should I have an incline?"),
  );
  const revised = {
    ...plan,
    steps: [{ ...walk, details: "1% incline" }, pulldown],
  };
  const edit = await coach(
    "fake",
    history,
    [],
    "",
    callPlan("revise", revised, ({ input }) => {
      assert.ok(
        input.at(-3).content.includes(JSON.stringify({ activePlan: plan })),
      );
      assert.deepEqual(input.at(-1), history.at(-1));
    }),
  );
  const result = withReply(history, edit);
  assert.deepEqual(
    result.filter((m) => m.plan).map((m) => m.plan),
    [revised],
  );
  assert.deepEqual(result[1], { role: "assistant", content: "Ready" });
  assert.deepEqual(history[1].plan, plan);
  assert.equal(result.at(-1).draft, undefined);
  syncChatTimers(history, result, () => assert.fail("Timer changed"));
});

test("a treadmill revision survives missing reply text", async () => {
  const history = [
    { role: "assistant", content: "Ready", plan },
    user("Sorry I meant more on the treadmill"),
  ];
  const longer = { ...plan, steps: [{ ...walk, target: 2400 }, pulldown] };
  for (const reply of [undefined, null, "  "]) {
    const request = async () =>
      Response.json({
        output: [
          {
            type: "function_call",
            name: "plan",
            arguments: JSON.stringify({ mode: "revise", plan: longer, reply }),
          },
        ],
      });
    const edit = await coach("fake", history, [], "", request);
    const result = withReply(history, edit);
    assert.equal(result.at(-1).content, "Workout plan updated.");
    assert.deepEqual(result.at(-1).plan, longer);
    assert.equal(result[0].plan, undefined);
  }
});

test("a new plan uses separate assistant text when the call omits reply", async () => {
  const request = async () =>
    Response.json({
      output: [
        {
          type: "function_call",
          name: "plan",
          arguments: JSON.stringify({ mode: "create", plan }),
        },
        { type: "message", content: [{ text: "Here's tomorrow's workout." }] },
      ],
    });
  const result = await coach("fake", [], [], "", request);
  assert.equal(result.content, "Here's tomorrow's workout.");
  assert.deepEqual(result.plan, plan);
});

test("Edit plan can target an older card within the ten-message budget", async () => {
  const other = { ...plan, title: "Other workout" };
  const messages = [
    { role: "assistant", content: "First", plan },
    ...Array.from({ length: 10 }, () => user("Thanks")),
    { role: "assistant", content: "Second", plan: other },
    user("Remove walking"),
  ];
  const request = callPlan(
    "revise",
    { ...plan, steps: [pulldown] },
    ({ input }) => {
      assert.equal(input.length, 11);
      assert.ok(input[1].content.includes(plan.title));
      assert.ok(!JSON.stringify(input).includes(other.title));
      assert.deepEqual(input.at(-1), messages.at(-1));
    },
  );
  const result = withReply(
    messages,
    await coach("fake", messages, [], "", request, 0),
  );
  assert.equal(result[0].plan, undefined);
  assert.equal(result.at(-3).plan, other);
  assert.deepEqual(result.at(-1).plan.steps, [pulldown]);
});

test("malformed Coach replies give a readable error and preserve sign-in errors", async () => {
  const retry =
    "Coach sent an incomplete response. Your message is saved here.";
  const broken = await coach("fake", [], [], "", async () =>
    Response.json({
      output: [{ type: "function_call", name: "plan", arguments: "{}" }],
    }),
  ).catch(coachErrorMessage);
  assert.equal(broken, retry);
  assert.equal(coachErrorMessage(new SyntaxError("Unexpected token")), retry);
  assert.equal(
    coachErrorMessage(new Error("Sign in again.")),
    "Sign in again.",
  );
});

test("invalid plans and revisions without a card fail before changing chat", async () => {
  for (const bad of [
    { ...plan, date: "2026-02-31" },
    { ...plan, steps: [] },
    { ...plan, steps: [{ ...walk, target: null }] },
    { ...plan, steps: [{ ...pulldown, repsPerSet: -1 }] },
  ]) {
    const reply = await coach("fake", [], [], "", callPlan("create", bad));
    assert.deepEqual(reply, { content: "Preview", cardUnavailable: true });
    const old = [{ role: "assistant", content: "Old", plan }];
    assert.equal(withReply(old, reply)[0].plan, plan);
  }
  assert.deepEqual(await coach("fake", [], [], "", callPlan("revise", plan)), {
    content: "Preview",
    cardUnavailable: true,
  });
});

test("null optional fields still produce usable cards and invalid cards keep their caption", async () => {
  const make = (step) => async () =>
    Response.json({
      output: [
        {
          type: "function_call",
          name: "plan",
          arguments: JSON.stringify({
            mode: "create",
            reply: "Shorter rest",
            plan: { ...plan, steps: [step] },
          }),
        },
      ],
    });
  const good = await coach(
    "fake",
    [],
    [],
    "",
    make({ ...pulldown, restSeconds: null, kg: null, assisted: null }),
  );
  assert.deepEqual(good.plan.steps, [pulldown]);
  const events = [];
  const result = await coach(
    "fake",
    [],
    [],
    "",
    make({ ...pulldown, target: 0 }),
    undefined,
    [],
    (event) => events.push(event),
  );
  assert.deepEqual(result, { content: "Shorter rest", cardUnavailable: true });
  assert.deepEqual(
    events.map((e) => e.stage),
    ["response", "invalid", "text_fallback"],
  );
  assert.equal(events[1].field, "plan.steps.0.target");
  assert.ok(!JSON.stringify(events).includes("Shorter rest"));
});

test("broken tool JSON cannot hide a separate text reply", async () => {
  const result = await coach("fake", [], [], "", async () =>
    Response.json({
      output: [
        { type: "function_call", name: "widget", arguments: "{" },
        { type: "message", content: [{ text: "Rest for one minute." }] },
      ],
    }),
  );
  assert.deepEqual(result, {
    content: "Rest for one minute.",
    cardUnavailable: true,
  });
});

test("Coach cannot add an unlisted cable exercise to a gym plan", async () => {
  const result = await coach("fake", [], [], "", callPlan("create", {
    ...plan, steps: [{ ...pulldown, label: "Rope pushdown", guideId: "lat" }],
  }));
  assert.equal(result.cardUnavailable, true);
  assert.equal(result.plan, undefined);
});

test("Coach suggests a machine for flat bench without claiming it is at the gym", async () => {
  const result = await coach("fake", [], [], "", callPlan("create", {
    ...plan, steps: [{ ...pulldown, label: "Flat bench press" }],
  }));
  assert.match(result.content,/Chest Press \(M970\)/);
  assert.equal(result.plan, undefined);
});
test("Coach accepts uncertain stations and plate machines but excludes absent models", async () => {
  const result = await coach("fake", [], [], "", callPlan("create", {
    ...plan, steps: ["Cable Jungle","Pure Strength chest press","Total Abdominal","Rotary Torso","Easy Chin/Dip"].map(label=>({...pulldown,label})),
  }));
  assert.deepEqual(result.plan.steps.map(s=>s.label),["Cable Jungle (M982)","Pure Strength chest press","Easy Chin/Dip (M987)"]);
  assert.equal(result.plan.steps[2].assisted,true);
});

test("focus revisions keep direct work for each priority alongside the rest of the session", async () => {
  const history = [
    { role: "assistant", content: "Is there a chest press?", plan },
    user("Keep upper body, focus on my chest and biceps. Two lifts are not enough."),
  ];
  const labels = [
    "Chest press",
    "Pec deck",
    "Machine biceps curl",
    "Lat pulldown",
    "Shoulder press",
    "Machine triceps extension",
    "Assisted pull-up",
  ];
  const steps = labels.map((label) => ({ ...pulldown, label, target: 3, repsPerSet: 10 }));
  const reply = await coach(
    "fake",
    history,
    [],
    "",
    callPlan("revise", { ...plan, steps }, (body) => {
      const { trainingGuidance: rules } = JSON.parse(body.input[0].content);
      assert.equal(rules.match(/Confirmed:/g).length, 1);
      assert.match(rules, /5-7 distinct lifts/);
      assert.match(rules, /Keep other muscle groups/);
      assert.match(rules, /Arm Curl \(M992\) \(machine biceps curl\)/);
      assert.match(rules, /Pulldowns are indirect/);
      assert.match(rules, /confirmed machines without asking/);
      assert.match(rules, /expand the actual card/);
      assert.match(rules, /quick or single-exercise/);
    }),
  );
  assert.equal(reply.replaces, 0);
  assert.deepEqual(
    reply.plan.steps.map((s) => s.label),
    [
      "Chest Press (M970)",
      "Pectoral Machine (M913)",
      "Arm Curl (M992)",
      "Lat pulldown",
      "Shoulder Press (M969)",
      "Machine triceps extension",
      "Easy Chin/Dip (M987)",
    ],
  );
  assert.equal(reply.plan.steps.at(-1).assisted, true);
});

test("explicit short sessions can contain a single direct exercise", async () => {
  const reply = await coach(
    "fake",
    [user("Just one quick biceps exercise")],
    [],
    "",
    callPlan("create", { ...plan, steps: [{ ...pulldown, label: "Machine biceps curl" }] }),
  );
  assert.deepEqual(
    reply.plan.steps.map((s) => s.label),
    ["Arm Curl (M992)"],
  );
});

test("an undersized revision gets one review while short sessions stay single-pass", async () => {
  const history = [{ role: "assistant", content: "Upper body", plan }];
  const short = ["M970 press", "M992 machine biceps curl"];
  const full = [...short, "M913 pec deck", "Lat pulldown", "Upper Back", "Shoulder press"];
  for (const [text, expected] of [
    ["Not enough, focus on chest and biceps", 2],
    ["Only 2 exercises, focus on chest", 1],
    ["Why just two exercises? That’s definitely not enough.", 2],
    ["Full body in 10 minutes", 1],
    ["Full upper body in 60 minutes", 2],
    ["تمرين كامل", 2],
  ]) {
    let calls = 0;
    const answer = await coach("fake", [...history, user(text)], [], "", async (url, init) => {
      const labels = ++calls === 1 ? short : full;
      if (calls > 1) assert.match(decodeCoach(init).input[0].content, /Review your first draft/);
      assert.equal(decodeCoach(init).input.at(-1).content, text);
      return callPlan("revise", {
        ...plan,
        steps: labels.map((label) => ({ ...pulldown, label })),
      })(url, init);
    });
    assert.equal(calls, expected);
    assert.equal(answer.plan.steps.length, expected === 2 ? 6 : 2);
    assert.equal(answer.replaces, 0);
  }
});

test("an expansion cannot replace the requested lifts with unrelated volume or fail the first reply", async () => {
  for (const fail of [true, false]) {
    let calls = 0;
    const answer = await coach(
      "fake",
      [user("Full session, focus on chest and biceps")],
      [],
      "",
      async (url, init) => {
        if (++calls === 2 && fail) throw Error("offline");
        const labels =
          calls === 1
            ? ["Chest press", "Biceps curl machine"]
            : [
                "Lat pulldown",
                "Upper Back",
                "Shoulder press",
                "Leg extension",
                "Machine triceps extension",
              ];
        return callPlan("create", {
          ...plan,
          steps: labels.map((label) => ({ ...pulldown, label })),
        })(url, init);
      },
    );
    assert.equal(calls, 2);
    assert.deepEqual(
      answer.plan.steps.map((step) => step.label),
      ["Chest Press (M970)", "Arm Curl (M992)"],
    );
  }
});

test("uncertain row identification gets choices without intercepting a workout edit", async () => {
  const { localCoach } = await import("../localCoach.ts");
  const { mentionedMachines } = await import("../equipment.ts");
  for (const prompt of ["Compare row machines", "I'm thinking of a seated row", "There is an exercise like a row"]) {
    const reply = localCoach([], prompt);
    assert.deepEqual(mentionedMachines(reply.content).map(item => item.id), ["M914", "M946", "M980"]);
    assert.equal(reply.plan, undefined);
  }
  assert.equal(localCoach([], "Add a row to my workout"), undefined);
  assert.equal(localCoach([{ pending: { state: "queued" } }], "Show me row machines"), undefined);
});

test("a Pulley row revision keeps the pulldown and accepts the extra exercise", async () => {
  const live = {
    role: "assistant", content: "Ready",
    plan: { ...plan, steps: [{ ...pulldown, id: "lat" }] },
    session: { date: plan.date, current: "lat", done: [], sets: { lat: [{ reps: 5, kg: 22 }] } },
  };
  for (const label of ["Pulley (M914) row", "M914 Seated cable row", "Pulley Row (M914)", "Pully row"]) {
    const history = [live, user("Please add it to the workout")];
    const result = await coach("fake", history, [], "", callPlan("revise", {
      ...plan, steps: [...live.plan.steps, { ...pulldown, label, id: "row" }],
    }, body => {
      const { trainingGuidance } = JSON.parse(body.input[0].content);
      assert.match(trainingGuidance, /M914 low cable/);
      assert.match(trainingGuidance, /keep existing steps/);
    }));
    const saved = withReply(history, result).at(-1);
    assert.deepEqual(saved.session, live.session);
    assert.deepEqual(saved.plan.steps.map(s => s.label), ["Lat pulldown", "Pulley (M914)"]);
    assert.equal(saved.plan.steps[1].kg, undefined);
  }
  for (const label of ["Pulley (M946) row", "Upper Back (M914)", "Pulley (M914) chest press", "Row"]) {
    const reply = await coach("fake", [live, user("Add a row")], [], "", callPlan("revise", {
      ...plan, steps: [...live.plan.steps, { ...pulldown, label }],
    }));
    assert.equal(reply.plan, undefined);
    assert.doesNotMatch(reply.content, /instead|swap/i);
  }
});

test("Coach accepts matching Selection model labels but rejects mismatched machines", async () => {
  for (const label of ["M990 Seated Leg Curl", "Technogym Selection M991 Leg Extension", "Leg extension (M991)"]) {
    const result = await coach("fake", [], [], "", callPlan("create", {
      ...plan, steps: [{ ...pulldown, label }],
    }));
    assert.equal(result.plan?.steps[0].label, label.includes("M990") ? "Leg Curl (M990)" : "Leg Extension (M991)");
  }
  for (const label of ["M990 Leg extension", "M991 Seated leg curl", "Standing leg curl"]) {
    const result = await coach("fake", [], [], "", callPlan("create", {
      ...plan, steps: [{ ...pulldown, label, guideId: "legCurl" }],
    }));
    assert.equal(result.plan, undefined);
  }
});
