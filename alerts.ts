import * as Notifications from "expo-notifications";
import { Alert, Linking, Platform } from "react-native";

const channelId = "timer-completion";
let warned = false;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function scheduleAlert(
  id: string,
  label: string,
  until: number,
): Promise<void> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: "Timer completion",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "rest_done.wav",
      vibrationPattern: [0, 250, 250, 250],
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
  await cancelAlert(id);
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: "Timer complete", body: label, sound: "rest_done.wav" },
    trigger:
      until <= Date.now()
        ? { channelId }
        : {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(until),
            channelId,
          },
  });
}

export async function cancelAlert(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
  await Notifications.dismissNotificationAsync(id);
}

export async function enablePreciseTiming() {
  try {
    const permission = await Notifications.requestExactAlarmPermissionsAsync();
    if (permission.granted)
      Alert.alert(
        "Precise timing enabled",
        "New timers can ring on time. Restart any running timer to apply this change.",
      );
  } catch {
    Alert.alert(
      "Open Android settings",
      "Allow Alarms & reminders for Setlist.",
    );
  }
}

// A permission dialog can outlive a pause or reset. Keep native writes ordered.
let pending = Promise.resolve();
export function syncAlert(id: string, label: string, until?: number) {
  pending = pending
    .then(() => (until ? scheduleAlert(id, label, until) : cancelAlert(id)))
    .catch((error) =>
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
    );
}

export async function openAlertSettings(): Promise<void> {
  await Linking.openSettings();
}
