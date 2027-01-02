import * as Effect from "effect/Effect";
import * as Semaphore from "effect/Semaphore";
import { nowMs } from "./pace.ts";
import * as Notifications from "expo-notifications";
import { Alert, Linking, Platform } from "react-native";
import { intervalAlerts, type Interval } from "./training";

const channelId = "timer-completion";
const intervalChannel = "interval-changes";
const intervalSound = "interval_change.wav";
let warned = false;

Notifications.setNotificationHandler({
  handleNotification: async ({ request }) => {
    const previous = request.content.data?.previousCue;
    if (typeof previous === "string")
      void Notifications.dismissNotificationAsync(previous).catch(() => {});
    return {
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    };
  },
});

export async function scheduleAlert(
  id: string,
  label: string,
  until: number,
  intervals: Interval[] = [],
): Promise<void> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: "Timer completion",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "rest_done.wav",
      vibrationPattern: [0, 250, 250, 250],
      enableVibrate: true,
    });
    if (intervals.length)
      await Notifications.setNotificationChannelAsync(intervalChannel, {
        name: "Interval changes",
        importance: Notifications.AndroidImportance.HIGH,
        sound: intervalSound,
        vibrationPattern: [0, 90, 70, 140],
        enableVibrate: true,
      });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted)
    permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted)
    throw new Error(
      "Notifications are disabled. Enable them in system settings to receive timer alerts.",
    );
  if (
    Platform.OS === "android" &&
    !(await Notifications.getExactAlarmPermissionsAsync()).granted &&
    !warned
  ) {
    warned = true;
    Alert.alert(
      "Timer alert timing",
      "Android may delay alerts unless Alarms & reminders are allowed for Setlist in system settings.",
      [
        { text: "Later" },
        {
          text: "Allow precise timing",
          onPress: () => void enablePreciseTiming(),
        },
      ],
    );
  }
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title: "Timer complete",
      body: label,
      sound: "rest_done.wav",
      data: intervals.length
        ? { previousCue: intervalId(id, intervals.length - 2) }
        : undefined,
    },
    trigger:
      until <= nowMs()
        ? { channelId }
        : {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(until),
            channelId,
          },
  });
  for (const [index, cue] of intervalAlerts(intervals, until).entries()) {
    if (cue.at <= nowMs()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: intervalId(id, index),
      content: {
        title: "Now: " + cue.label,
        body: `${label} · Interval ${index + 2} of ${intervals.length}`,
        sound: intervalSound,
        data: index ? { previousCue: intervalId(id, index - 1) } : undefined,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(cue.at),
        channelId: intervalChannel,
      },
    });
  }
}

const intervalId = (id: string, index: number) => id + "-interval-" + index;

export async function cancelAlert(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
  await Notifications.dismissNotificationAsync(id);
}

export type AlertPermissions = {
  notifications: boolean;
  canAskNotifications: boolean;
  exactAlarms: boolean;
};

export async function checkAlertPermissions(): Promise<AlertPermissions> {
  let notifications = true;
  let canAskNotifications = true;
  let exactAlarms = true;
  try {
    const status = await Notifications.getPermissionsAsync();
    notifications = !!status.granted;
    canAskNotifications = status.canAskAgain !== false;
  } catch {
    notifications = true;
  }
  if (Platform.OS === "android") {
    try {
      const exact = await Notifications.getExactAlarmPermissionsAsync();
      exactAlarms = !!exact.granted;
    } catch {
      exactAlarms = true;
    }
  }
  return { notifications, canAskNotifications, exactAlarms };
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    let status = await Notifications.getPermissionsAsync();
    if (status.granted) return true;
    if (status.canAskAgain !== false) {
      status = await Notifications.requestPermissionsAsync();
      if (status.granted) return true;
    }
    await openAlertSettings();
    return false;
  } catch {
    await openAlertSettings().catch(() => {});
    return false;
  }
}

export async function enablePreciseTiming(silent = false): Promise<boolean> {
  try {
    const permission = await Notifications.requestExactAlarmPermissionsAsync();
    if (permission.granted && !silent)
      Alert.alert(
        "Precise timing enabled",
        "New timers can ring on time. Restart any running timer to apply this change.",
      );
    return !!permission.granted;
  } catch {
    if (!silent)
      Alert.alert(
        "Open Android settings",
        "Allow Alarms & reminders for Setlist.",
      );
    return false;
  }
}

// A permission dialog can outlive a pause or reset. Keep native writes ordered.
const nativeWrites = Semaphore.makeUnsafe(1);
export function syncAlert(
  id: string,
  label: string,
  until?: number,
  intervals: Interval[] = [],
) {
  const operation = Effect.tryPromise({
    try: async () => {
      await cancelAlert(id);
      // An edited plan can have fewer boundaries than the native schedule.
      if (id === "session-clock" || id.startsWith("coach-") || intervals.length) {
        const prefix = id + "-interval-";
        const [scheduled, presented] = await Promise.all([
          Notifications.getAllScheduledNotificationsAsync(),
          Notifications.getPresentedNotificationsAsync(),
        ]);
        const ids = new Set([
          ...scheduled.map((r) => r.identifier),
          ...presented.map((n) => n.request.identifier),
        ]);
        for (const key of ids)
          if (key.startsWith(prefix)) await cancelAlert(key);
      }
      if (until) await scheduleAlert(id, label, until, intervals);
    },
    catch: (error) => error,
  });
  Effect.runFork(
    nativeWrites
      .withPermits(1)(operation)
      .pipe(
        Effect.catch((error) =>
          Effect.sync(() =>
            Alert.alert(
              "Timer alert unavailable",
              error instanceof Error
                ? error.message
                : "Check Android notification settings.",
              [
                { text: "OK" },
                { text: "Settings", onPress: () => void openAlertSettings() },
              ],
            ),
          ),
        ),
      ),
  );
}

export async function openAlertSettings(): Promise<void> {
  await Linking.openSettings();
}
