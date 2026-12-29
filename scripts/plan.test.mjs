import { decodeCoach } from "./coach-wire.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  coach,
  coachErrorMessage,
  syncChatTimers,
  widgetContext,
  withReply,
} from "../training.ts";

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

test("malformed Coach replies give a readable retry message and preserve sign-in errors", async () => {
  const retry =
    "Coach sent an incomplete response. Your message is ready to retry.";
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
