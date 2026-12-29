import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const mocks = {
  "react-native": `export const Platform={OS:"android"}, Linking={}, Alert={alert:assertNever};
    function assertNever(message) { throw new Error(message); }`,
  "expo-notifications": `
    export const scheduled = new Map(), presented = new Map(), channels = new Map();
    export const AndroidImportance={HIGH:4}, SchedulableTriggerInputTypes={DATE:"date"};
    export let handler;
    export function setNotificationHandler(h){handler=h}
    export const getPermissionsAsync = () => ({granted:true});
    export const getExactAlarmPermissionsAsync = getPermissionsAsync;
    export const setNotificationChannelAsync = (id,c) => channels.set(id,c);
    export const getAllScheduledNotificationsAsync = () => [...scheduled.values()];
    export const getPresentedNotificationsAsync = () => [...presented.values()];
    export const cancelScheduledNotificationAsync = id => scheduled.delete(id);
    export const dismissNotificationAsync = async id => presented.delete(id);
    export const scheduleNotificationAsync = r => scheduled.set(r.identifier,r);
  `,
};
const hooks = registerHooks({
  resolve(name, context, resolve) {
    if (Object.hasOwn(mocks, name))
      return { shortCircuit: true, url: "data:text/javascript," + encodeURIComponent(mocks[name]) };
    return resolve(name === "./training" ? "./training.ts" : name, context);
  },
});
const native = await import("expo-notifications");
const { syncAlert } = await import("../alerts.ts");
hooks.deregister();

test("one native interval cue covers foreground and background, with scoped cleanup", async (t) => {
  const { scheduled, presented, channels, handler } = native;
  const id = "session-clock";
  const key = id + "-interval-0";
  const phases = [
    { seconds: 120, label: "5 km/h easy walk" },
    { seconds: 660, label: "5.5 km/h brisk walk" },
  ];
  const until = Date.now() + 780000;
  scheduled.set("coach-1", { identifier: "coach-1" });
  scheduled.set(id + "-interval-4", { identifier: id + "-interval-4" });
  presented.set(key, { request: { identifier: key } });
  syncAlert(id, "Treadmill", until, phases);
  await t.waitFor(() => assert.ok(scheduled.has(key)));
  assert.deepEqual([...scheduled.keys()], ["coach-1", id, key]);
  assert.equal(presented.size, 0);
  const cue = scheduled.get(key);
  assert.equal(cue.content.title, "Now: 5.5 km/h brisk walk");
  assert.equal(+cue.trigger.date, until - 660000);
  assert.equal(channels.get(cue.trigger.channelId).sound, "interval_change.wav");
  assert.notEqual(cue.trigger.channelId, scheduled.get(id).trigger.channelId);
  assert.equal((await handler.handleNotification({ request: cue })).shouldShowBanner, true);
  syncAlert(id, "Treadmill");
  await t.waitFor(() => assert.ok(!scheduled.has(key)));
  assert.deepEqual([...scheduled.keys()], ["coach-1"]);
  syncAlert(id, "Treadmill", Date.now() + 60000, phases);
  await t.waitFor(() => assert.ok(scheduled.has(id)));
  assert.deepEqual([...scheduled.keys()], ["coach-1", id]);
});
