import React from "react";
import { Alert, AppState, NativeModules, Text } from "react-native";
import { read, write } from "./store";
import { Group, Button, s } from "./ui";
import { restSchedule, workoutSchedule } from "./floating.ts";
import type { Plan, Session } from "./training";

const native = NativeModules.FloatingTimer as undefined | {
  sync(schedule: string): void;
  allowed(): Promise<boolean>;
  request(): Promise<boolean>;
};
const key = "floatingTimer";
let planned = false;

export function syncTrackerTimer(tracker: { until: number; sets: number[]; exercise: string }) {
  if (planned || !native) return;
  native.sync(tracker.until && read(key, false)
    ? JSON.stringify(restSchedule(tracker.until, tracker.exercise, tracker.sets.length + 1))
    : "");
}

function sync(plan?: Plan, session?: Session) {
  if (!native) return;
  planned = !!session;
  if (!planned) {
    syncTrackerTimer(read("active", { until: 0, sets: [], exercise: "" }));
    return;
  }
  native.sync(JSON.stringify(read(key, false) ? workoutSchedule(plan, session) : undefined) ?? "");
}

export function useFloatingTimer(plan?: Plan, session?: Session) {
  const [enabled, setEnabled] = React.useState(() => read<boolean>(key, false));
  const [allowed, setAllowed] = React.useState(false);
  React.useEffect(() => {
    if (!native || !enabled) return;
    const check = () => void native.allowed().then(setAllowed);
    check();
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") check();
    });
    return () => sub.remove();
  }, [enabled]);
  React.useEffect(() => sync(plan, session), [plan, session, enabled, allowed]);
  if (!native) return null;

  function toggle(value: boolean) {
    write(key, value);
    setEnabled(value);
  }
  async function enable() {
    toggle(true);
    if (!(await native!.allowed()) && !(await native!.request()))
      Alert.alert("Open Android Settings", "Find Display over other apps and allow Setlist. Timer alerts still work independently.");
  }
  return (
    <Group title="Floating workout timer">
      <Text style={s.sub}>
        Show your pace and rest countdown over other apps while you train.
        Android requires Display over other apps access. Choose Setlist in the
        list. Drag to move, tap to return, or tap × to hide until you return.
        {enabled && !allowed
          ? " Access is off. Your usual timer alerts are unchanged."
          : ""}
      </Text>
      {(!enabled || !allowed) && (
        <Button
          label={
            enabled ? "Allow display over other apps" : "Enable floating timer"
          }
          onPress={() => void enable()}
        />
      )}
      {enabled && (
        <Button label="Disable floating timer" onPress={() => toggle(false)} />
      )}
    </Group>
  );
}
