import { coachTools } from "./coach-tools.mjs";
import { decodeCoach } from "./coach-wire.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  today,
  entry,
  coach,
  timerLeft,
  widgetValue,
  syncChatTimers,
  widgetContext,
  mergeSQL,
  migrate,
  journalSQL,
  coachJournalLimit,
  backup,
} from "../training.ts";
const w = {
  kind: "treadmill",
  date: "2026-01-03",
  minutes: 30,
  speed: 5,
  incline: 0,
  moderate: 20,
  vigorous: 9,
  peak: null,
  notes: "",
};
test("real dates, zone limits and completed reps", () => {
  assert.equal(today(new Date("2026-01-02T21:05:00Z")), w.date);
  for (const bad of [
    { ...w, date: "2026-02-30" },
    { ...w, vigorous: 11 },
    {
      kind: "strength",
      exercise: "Row",
      date: w.date,
      kg: null,
      assisted: false,
      sets: [],
      notes: "",
    },
  ])
    assert.throws(() => entry.parse(bad));
  assert.equal(timerLeft(60001, 1000), 60);
  assert.equal(timerLeft(1, 2000), 0);
});
test("repeat imports preserve edits", () => {
  const db = new DatabaseSync(":memory:");
  migrate({ execSync: (sql) => db.exec(sql) });
  const insert = db.prepare(mergeSQL);
  const { rows } = backup.parse({ version: 1, rows: [{ id: "one", data: w }] });
  insert.run(rows[0].id, JSON.stringify(w));
  assert.equal(insert.run("one", "replacement").changes, 0);
  assert.deepEqual(
    JSON.parse(db.prepare("select data from journal").get().data),
    w,
  );
  db.close();
});
test("upgrading a journal keeps newest-first ties and bounds the Coach read", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("create table journal(id TEXT PRIMARY KEY, data TEXT NOT NULL)");
  const insert = db.prepare(mergeSQL);
  for (let i = 0; i < 20; i++) insert.run(String(i), JSON.stringify(w));
  insert.run("old", JSON.stringify({ ...w, date: "2025-01-03" }));
  const adapter = { execSync: (sql) => db.exec(sql) };
  migrate(adapter);
  migrate(adapter);
  const recent = `${journalSQL} limit ${coachJournalLimit}`;
  const ids = (sql) => db.prepare(sql).all().map((row) => row.id);
  assert.equal(ids(journalSQL).length, 21);
  assert.equal(ids(journalSQL).at(-1), "old");
  assert.deepEqual(ids(recent), Array.from({ length: 15 }, (_, i) => String(19 - i)));
  db.prepare("insert or replace into journal values(?,?)").run("0", JSON.stringify(w));
  db.exec("delete from journal where id='19'");
  assert.deepEqual(ids(recent).slice(0, 3), ["0", "18", "17"]);
  const plan = db.prepare("explain query plan " + recent).all().map((r) => r.detail).join(" ");
  assert.match(plan, /journal_date/);
  assert.doesNotMatch(plan, /TEMP B-TREE/);
  db.close();
});
test("coach returns validated draft and never writes", async () => {
  const mock = async (url, init) => {
    assert.equal(url, "https://kestrel-667f9182.up.railway.app/v1/setlist/coach");
    assert.equal(init.headers.Authorization, "Bearer fake");
    const body = decodeCoach(init);
    assert.equal(body.live, false);
    assert.ok(coachTools.find((tool) => tool.name === "draft").parameters.properties.workout.anyOf);
    return Response.json({
      output: [
        {
          type: "function_call",
          name: "draft",
          arguments: JSON.stringify({ workout: w }),
        },
      ],
    });
  };
  const rows = [];
  assert.deepEqual((await coach("fake", [], rows, "", mock)).draft, w);
  assert.equal(rows.length, 0);
  await assert.rejects(
    coach(
      "fake",
      [],
      rows,
      "",
      async () => new Response(null, { status: 401 }),
    ),
    /Sign in to Kestrel/,
  );
});

import { accessToken, authorize, configureSession, signOut } from "../kestrel.ts";

test("Kestrel rejects wrong callbacks before exchanging a code", async () => {
  const code = "c".repeat(43);
  let exchanges = 0;
  for (const callback of [
    "app.setlist.dev:/oauth2redirect?state=ok",
    "app.setlist:/oauth2redirect?state=bad",
    "app.setlist:/oauth2redirect?state=ok&state=bad",
    "app.setlist:/oauth2redirect?state=ok&code=duplicate",
    "app.setlist:/oauth2redirect?state=ok&error=denied",
  ]) {
    await assert.rejects(
      authorize(
        false,
        "ok",
        "secret",
        "challenge",
        async () => callback + "&code=" + code,
        async () => {
          exchanges++;
        },
      ),
      /Invalid callback/,
    );
  }
  assert.equal(exchanges, 0);
});

test("Kestrel keeps PKCE verifier out of browser and clears rejected sessions", async (t) => {

  const code = "c".repeat(43);
  for (const dev of [true, false]) {
    const redirect = dev
      ? "app.setlist.dev:/oauth2redirect"
      : "app.setlist:/oauth2redirect";
    await authorize(
      dev,
      "state",
      "secret",
      "challenge",
      async (url, uri) => {
        assert.equal(uri, redirect);
        assert.doesNotMatch(url, /secret/);
        const { searchParams } = new URL(url);
        assert.equal(searchParams.get("code_challenge_method"), "S256");
        assert.equal(searchParams.get("code_challenge"), "challenge");
        assert.equal(
          searchParams.get("client_id"),
          dev ? "setlist-dev" : "setlist",
        );
        return uri + "?state=state&code=" + code;
      },
      async (url, options) => {
        assert.equal(
          url,
          "https://kestrel-667f9182.up.railway.app/oauth/token",
        );
        const data = new URLSearchParams(options.body);
        assert.equal(data.get("code_verifier"), "secret");
        assert.equal(data.get("redirect_uri"), redirect);
        assert.equal(data.get("code"), code);
        return Response.json({
          access_token: "test-token",
          token_type: "Bearer",
        });
      },
    );
    assert.equal(accessToken(), "test-token");
    const request = async () => new Response(null, { status: 401 });
    await assert.rejects(
      coach(accessToken(), [], [], "", request),
      /Sign in to Kestrel/,
    );
    assert.equal(accessToken(), undefined);
  }
});

test("Kestrel cancels cleanly and restores a persistent token until revocation", async (t) => {
  let saved = "";
  const restore = () => configureSession(() => saved, value => { saved = value; });
  restore();
  t.after(() => configureSession(() => null, () => {}));

  const exchange = async () =>
    Response.json({
      access_token: "temporary",
      token_type: "Bearer",
    });
  await authorize(
    false,
    "state",
    "secret",
    "challenge",
    async () => undefined,
    exchange,
  );
  assert.equal(accessToken(), undefined);
  await authorize(
    false,
    "state",
    "secret",
    "challenge",
    async (_, uri) => uri + "?state=state&code=" + "a".repeat(43),
    exchange,
  );
  assert.equal(accessToken(), "temporary");
  assert.equal(saved, "temporary");
  restore();
  assert.equal(accessToken(), "temporary");
  await assert.rejects(signOut(async () => new Response(null, { status: 503 })));
  assert.equal(accessToken(), "temporary");
  await signOut(async (url, options) => {
    assert.equal(new URL(url).pathname, "/oauth/revoke");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer temporary");
    return new Response(null, { status: 204 });
  });
  assert.equal(saved, "");
  assert.equal(accessToken(), undefined);
});

test("Coach proposes idle widgets and only receives visible progress", async () => {
  for (const kind of ["timer", "counter", "sets"]) {
    const spec = { kind, target: 12, label: "Upper Back" };
    const request = async (_, init) => {
      const body = decodeCoach(init);
      const last = body.input.at(-1);
      assert.deepEqual(Object.keys(last).sort(), ["content", "role"]);
      assert.match(last.content, /"current":4/);
      return Response.json({
        output: [
          { type: "message", content: [{ text: "Ready" }] },
          {
            type: "function_call",
            name: "widget",
            arguments: JSON.stringify({ ...spec, until: 123, value: 7 }),
          },
        ],
      });
    };
    const result = await coach(
      "fake",
      [{ role: "assistant", content: "Upper Back", widget: { ...spec, value: 4 } }],
      [],
      "",
      request,
    );
    assert.deepEqual(result.widget, spec);
    assert.equal(result.draft, undefined);
    assert.equal(widgetValue(result.widget), kind === "timer" ? 12 : 0);
  }
});
test("Coach rejects malformed widgets", async () => {
  for (const target of [0, -1, 1.5, 3601, "60"]) {
    await assert.rejects(
      coach("fake", [], [], "", async () =>
        Response.json({
          output: [
            {
              type: "function_call",
              name: "widget",
              arguments: JSON.stringify({
                kind: "timer",
                label: "Rest",
                target,
              }),
            },
          ],
        }),
      ),
      { name: "ZodError" },
    );
  }
});
test("chat timer uses persisted deadlines and paused values", () => {
  const timer = { kind: "timer", target: 60, label: "Rest", until: 61000 };
  assert.equal(widgetValue(JSON.parse(JSON.stringify(timer)), 15500), 46);
  assert.equal(widgetValue(timer, 62000), 0);
  assert.equal(
    widgetValue({ ...timer, until: undefined, value: 46 }, 90000),
    46,
  );
});

test("Coach receives the finished open set before suggesting rest", async () => {
  const card = (kind, label, target) => Response.json({
    output: [{ type: "function_call", name: "widget",
      arguments: JSON.stringify({kind, label, target, finished: true, value: 99}) }],
  });
  const conversation = [
    {role:"user", content:"I'm doing rows at 30 kg."},
    {role:"user", content:"Another set to failure."},
  ];
  const reply = await coach("fake", conversation, [], "", async (_,init)=>{
    const body = decodeCoach(init);
    assert.deepEqual(body.input.slice(-2), conversation);
    return card("counter", "Rows 30 kg", null);
  });
  assert.deepEqual(reply.widget, {kind:"counter",label:"Rows 30 kg",target:null});
  assert.equal(widgetValue(reply.widget),0);
  const rest = await coach("fake", [...conversation,
    {role:"assistant",content:reply.content,widget:{...reply.widget,value:17,finished:true}},
    {role:"user",content:"How long should I rest?"}], [], "", async (_,init)=>{
      const previous = decodeCoach(init).input.at(-2).content;
      assert.match(previous,/Rows 30 kg/);
      assert.match(previous,/"current":17,"finished":true/);
      return card("timer","Rest after rows",90);
    });
  assert.equal(widgetValue(rest.widget),90);
  for(const kind of ["timer","sets"]) {
    await assert.rejects(coach("fake",[],[],"",async()=>card(kind,"Rows",null)),/Missing/);
  }
});

test("Coach receives set history and timer state without private alert IDs", async () => {
  const cards = [
    { kind: "sets", label: "Rows", target: 3, repsPerSet: 10, setReps: [10, null], value: 2, alertId: "private" },
    { kind: "timer", label: "Rest", target: 90 },
    { kind: "timer", label: "Rest", target: 90, value: 40 },
    { kind: "timer", label: "Rest", target: 90, until: Date.now() + 60000 },
    { kind: "timer", label: "Rest", target: 90, finished: true, value: 0 },
  ];
  await coach("fake", cards.map(widget => ({role: "assistant", content: widget.label, widget})), [], "", async (_, init) => {
    const body = decodeCoach(init);
    const content = body.input.slice(1).map(item => item.content);
    assert.match(content[0], /"setReps":\[10,null\]/);
    assert.match(content[0], /"repsPerSet":10/);
    assert.doesNotMatch(JSON.stringify(body), /private/);
    assert.deepEqual(content.slice(1).map(value => JSON.parse(value.slice(value.indexOf("{"))).status), ["idle", "paused", "running", "completed"]);
    assert.ok(coachTools.find(tool => tool.name === "widget").parameters.properties.repsPerSet);
    assert.equal(coachTools.find(tool => tool.name === "widget").parameters.properties.setReps, undefined);
    return Response.json({output: [{type: "message", content: [{text: "Ready"}]}]});
  });
});

test("timer alarm follows adjustments, pause, restart and chat clearing independently", () => {
  const events = [];
  const card = (until) => ({
    role: "assistant", content: "Rest",
    widget: {kind: "timer", label: "Rest", target: 60, until},
  });
  const sync = (...args) => events.push(args);
  let before = [card(), card(80000)];
  for (const until of [60000, 75000, 75000, undefined, 90000]) {
    const after = [card(until), before[1]];
    syncChatTimers(before, after, sync);
    before = after;
  }
  syncChatTimers(before, [], sync);
  assert.deepEqual(events, [
    ["coach-0", "Rest", 60000],
    ["coach-0", "Rest", 75000],
    ["coach-0", "Rest", undefined],
    ["coach-0", "Rest", 90000],
    ["coach-0", "Rest", undefined],
    ["coach-1", "Rest", undefined],
  ]);
});
test("Coach sees completed targets and ongoing sets consistently", () => {
  const sets = {kind: "sets", label: "Rows", target: 2};
  assert.equal(widgetContext({...sets, value: 1}).status, "in progress");
  assert.equal(widgetContext({...sets, value: 2}).status, "completed");
});
