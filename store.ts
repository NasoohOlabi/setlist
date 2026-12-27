import * as SQLite from "expo-sqlite";
import { randomUUID } from "expo-crypto";
import { File, Paths } from "expo-file-system";
import { getDocumentAsync } from "expo-document-picker";
import { shareAsync } from "expo-sharing";
import type { CoachEvent, Diagnostic } from "./diagnostics.ts";
import {
  restoreOutbox,
  type Message,
  backup,
  entry,
  coachJournalLimit,
  journalSQL,
  mergeSQL,
  migrate,
  today,
  type Entry,
  type Row,
} from "./training";

const db = SQLite.openDatabaseSync("setlist.db");
migrate(db);
export function read<T>(key: string, fallback: T): T {
  const row = db.getFirstSync<{ value: string }>(
    "select value from settings where key=?",
    key,
  );
  return row ? JSON.parse(row.value) : fallback;
}
export function write(key: string, value: unknown) {
  db.runSync(
    "insert or replace into settings values(?,?)",
    key,
    JSON.stringify(value),
  );
}
export function coachEvents(): CoachEvent[] {
  return read("coachEvents", []);
}
export function recordCoach(messageId: string, event: Diagnostic) {
  try {
    const events = coachEvents().slice(-299);
    events.push({ ...event, messageId, at: Date.now() });
    write("coachEvents", events);
  } catch {
    // A diagnostic write must never fail a send or cause a second request.
  }
}
export async function shareCoachEvents() {
  const file = new File(Paths.cache, "Setlist-Coach-diagnostics.json");
  file.create({ overwrite: true });
  try {
    file.write(JSON.stringify({ version: 1, events: coachEvents() }, null, 2));
    await shareAsync(file.uri, { mimeType: "application/json" });
  } finally {
    if (file.exists) file.delete();
  }
}
export function loadConversation() {
  const saved = read<Message[]>("chat", []);
  const messages = restoreOutbox(saved, randomUUID);
  const recovered = messages.filter((m, i) => m !== saved[i]);
  if (recovered.length) {
    try {
      write("chat", messages);
    } catch {
      /* Keep recovered text accessible. */
    }
    for (const m of recovered)
      recordCoach(m.pending!.id, { stage: "interrupted" });
  }
  return messages;
}
function journalRows(sql: string): Row[] {
  return db
    .getAllSync<{ id: string; data: string }>(sql)
    .map((r) => ({ id: r.id, data: JSON.parse(r.data) }));
}
export function list() {
  return journalRows(journalSQL);
}
export function recentJournal() {
  return journalRows(`${journalSQL} limit ${coachJournalLimit}`);
}
export function save(data: Entry, id: string = randomUUID()) {
  db.runSync(
    "insert or replace into journal values(?,?)",
    id,
    JSON.stringify(entry.parse(data)),
  );
  return id;
}
export function remove(id: string) {
  db.runSync("delete from journal where id=?", id);
}
export async function restore() {
  const result = await getDocumentAsync({ type: "*/*" });
  if (result.canceled) return;
  const file = new File(result.assets[0].uri);
  const data = backup.parse(JSON.parse(await file.text()));
  let added = 0;
  db.withTransactionSync(() => {
    for (const row of data.rows)
      added += db.runSync(mergeSQL, row.id, JSON.stringify(row.data)).changes;
    if (data.profile && !read("profile", "")) write("profile", data.profile);
  });
  return added;
}
export async function share() {
  const file = new File(Paths.cache, "Setlist-" + today() + ".json");
  file.write(
    JSON.stringify({ version: 1, rows: list(), profile: read("profile", "") }),
  );
  try {
    await shareAsync(file.uri, { mimeType: "application/json" });
  } finally {
    if (file.exists) file.delete();
  }
}
export function saveWorkout(entries: Entry[], messages: unknown) {
  db.withTransactionSync(() => {
    entries.forEach((e) => save(e));
    write("chat", messages);
  });
}
