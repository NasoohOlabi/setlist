import React from "react";
import { Alert, AppState, NativeModules, Text, View } from "react-native";
import { read, write } from "./store";
import { Button, s, color, size, radius, space } from "./ui";
import { trackerSchedule, workoutSchedule, type TrackerClock } from "./floating.ts";
import type { Plan, Session } from "./training";

const native = NativeModules.FloatingTimer as undefined | {
  sync(schedule: string): void;
  allowed(): Promise<boolean>;
  request(): Promise<boolean>;
};
const key = "floatingTimer";
let planned = false;

export function syncTrackerTimer(tracker: TrackerClock) {
  if (planned || !native) return;
  native.sync(read(key, false) ? JSON.stringify(trackerSchedule(tracker)) ?? "" : "");
}

function sync(plan?: Plan, session?: Session) {
  if (!native) return;
  planned = !!session;
  if (!planned) {
    syncTrackerTimer(read("active", { until: 0, sets: [] }));
    return;
  }
  native.sync(JSON.stringify(read(key, false) ? workoutSchedule(plan, session) : undefined) ?? "");
}

export async function checkOverlayPermission(): Promise<boolean> {
  if (!native) return true;
  try {
    return await native.allowed();
  } catch {
    return true;
  }
}

export async function requestOverlayPermission(): Promise<boolean> {
  if (!native) return true;
  try {
    if (await native.allowed()) return true;
    if (!(await native.request()))
      Alert.alert(
        "Open Android Settings",
        "Find Display over other apps and allow Setlist. Timer alerts still work independently.",
      );
    return await native.allowed();
  } catch {
    return false;
  }
}

export function useFloatingTimer(
  plan?: Plan,
  session?: Session,
  onToggle?: (enabled: boolean) => void,
) {
  const [enabled, setEnabled] = React.useState(() => read<boolean>(key, false));
  const [allowed, setAllowed] = React.useState(false);
  React.useEffect(() => {
    if (!native || !enabled) return;
    const check = () => void native.allowed().then(setAllowed);
    check();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => sub.remove();
  }, [enabled]);
  React.useEffect(() => sync(plan, session), [plan, session, enabled, allowed]);
  if (!native) return null;

  function toggle(value: boolean) {
    write(key, value);
    setEnabled(value);
    onToggle?.(value);
  }
  async function enable() {
    toggle(true);
    await requestOverlayPermission();
  }
  const status = !enabled ? "Off" : allowed ? "On" : "Needs access";
  return (
    <View style={{ gap: space.xs }}>
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <Text style={s.item}>Floating workout timer</Text>
        <View
          style={{
            borderRadius: radius.pill,
            paddingHorizontal: space.sm,
            paddingVertical: 2,
            backgroundColor:
              enabled && allowed ? color.successTint : color.control,
          }}
        >
          <Text
            style={{
              fontSize: size.micro,
              fontWeight: "700",
              color: enabled && allowed ? color.success : color.muted,
            }}
          >
            {status}
          </Text>
        </View>
      </View>
      <Text style={s.meta}>
        Keep a draggable clock over other apps during sets and rest.
        {enabled && !allowed
          ? " Allow Display over other apps for Setlist."
          : ""}
      </Text>
      <View style={s.row}>
        {(!enabled || !allowed) && (
          <Button
            fill
            compact
            tone={enabled ? "primary" : "soft"}
            label={
              enabled
                ? "Allow display over other apps"
                : "Enable floating timer"
            }
            onPress={() => void enable()}
          />
        )}
        {enabled && (
          <Button
            fill
            compact
            label="Disable floating timer"
            onPress={() => toggle(false)}
          />
        )}
      </View>
    </View>
  );
}
