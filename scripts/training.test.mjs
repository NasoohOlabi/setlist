import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  today,
  entry,
  coach,
  timerLeft,
  mergeSQL,
  migrate,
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
test("coach returns validated draft and never writes", async () => {
  const mock = async (url, init) => {
    assert.equal(url, "https://kestrel-667f9182.up.railway.app/v1/responses");
    assert.equal(init.headers.Authorization, "Bearer fake");
    const body = JSON.parse(init.body);
    assert.equal(body.store, false);
    assert.ok(body.tools[0].parameters.properties.workout.anyOf);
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

import { accessToken, authorize, signOut } from "../kestrel.ts";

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
  t.after(signOut);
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
          expires_in: 900,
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

test("Kestrel cancels cleanly and expires the in-memory token before its deadline", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  t.after(signOut);
  const exchange = async () =>
    Response.json({
      access_token: "temporary",
      expires_in: 900,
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
  t.mock.timers.tick(900_000);
  assert.equal(accessToken(), undefined);
});
