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
  const mock = async (_, init) => {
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
    /401/,
  );
});
