import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, NativeModules, Text, View } from "react-native";
import { File } from "expo-file-system";
import { shareAsync } from "expo-sharing";
import { read, write } from "./store";
import { Button, Group, s, blue, color, size, radius, space } from "./ui";
import type { Plan, Session } from "./training";

export type MotionStatus = {
  recording: boolean;
  sessionId: string | null;
  samples: number;
  events: number;
  sessions: number;
  totalBytes: number;
  sensors: string[];
};

const native = NativeModules.MotionRecorder as
  | undefined
  | {
      start(metaJson: string): Promise<{ id: string; sensors: string[] }>;
      mark(eventJson: string): void;
      stop(): Promise<void>;
      status(): Promise<MotionStatus>;
      exportAll(): Promise<string | null>;
      clear(): Promise<void>;
    };

const storageKey = "motionRecording";
let workoutOwnsRecorder = false;

export function motionRecordingEnabled() {
  return read<boolean>(storageKey, false);
}

export function markMotionEvent(
  ev: string,
  data?: Record<string, unknown>,
) {
  if (!native || !motionRecordingEnabled()) return;
  try {
    native.mark(JSON.stringify({ ev, ...data }));
  } catch {
    /* Never disrupt workout interactions if telemetry serialization fails. */
  }
}

export function syncTrackerMotion(tracker: {
  exercise: string;
  sets: number[];
  until: number;
  pace?: { started?: number; parts?: unknown[] };
}) {
  if (workoutOwnsRecorder || !native) return;
  const active =
    !!tracker.sets.length ||
    !!tracker.until ||
    tracker.pace?.started != null ||
    !!tracker.pace?.parts?.length;
  if (motionRecordingEnabled() && active) {
    void native
      .start(
        JSON.stringify({
          id: "quick-" + tracker.exercise.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24),
          title: tracker.exercise,
          source: "quick_set",
        }),
      )
      .catch(() => {});
  } else {
    void native.stop().catch(() => {});
  }
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function useMotionTelemetry(plan?: Plan, session?: Session) {
  const [enabled, setEnabled] = useState(() => motionRecordingEnabled());
  const [stats, setStats] = useState<MotionStatus | null>(null);
  const lastStep = useRef<string | undefined>(undefined);
  const mounted = useRef(true);

  const activeWorkout = !!plan && !!session && !session.review && !session.done.includes(session.current);
  const sessionKey = plan && session ? `${session.date ?? "live"}-${plan.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}` : undefined;

  const refresh = useCallback(async () => {
    if (!native) return;
    try {
      const next = await native.status();
      if (mounted.current) setStats(next);
    } catch {
      /* Ignore status read errors. */
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      mounted.current = false;
      sub.remove();
    };
  }, [refresh]);

  useEffect(() => {
    if (!native || !enabled || !activeWorkout) return;
    const timer = setInterval(() => void refresh(), 2000);
    return () => clearInterval(timer);
  }, [enabled, activeWorkout, refresh]);

  useEffect(() => {
    if (!native) return;
    workoutOwnsRecorder = activeWorkout;
    if (enabled && activeWorkout && plan && session && sessionKey) {
      void native
        .start(
          JSON.stringify({
            id: sessionKey,
            title: plan.title,
            exercises: plan.steps.length,
            source: "workout",
          }),
        )
        .then(() => {
          const step = plan.steps.find((item) => item.id === session.current);
          if (step && lastStep.current !== session.current) {
            lastStep.current = session.current;
            markMotionEvent("exercise_active", {
              ex: step.label,
              kind: step.kind,
              set: (session.sets[session.current]?.length ?? 0) + 1,
              target: step.target ?? 1,
            });
          }
          return refresh();
        })
        .catch(() => {});
    } else {
      lastStep.current = undefined;
      if (!activeWorkout && !enabled) {
        void native.stop().then(refresh).catch(() => {});
      } else if (!enabled || !activeWorkout) {
        void native.stop().then(refresh).catch(() => {});
      }
    }
  }, [enabled, activeWorkout, sessionKey, plan, session?.current, refresh]);

  const toggle = useCallback(
    (next: boolean) => {
      write(storageKey, next);
      setEnabled(next);
      if (!next && native) void native.stop().then(refresh).catch(() => {});
    },
    [refresh],
  );

  const exportData = useCallback(async () => {
    if (!native) return;
    try {
      const uri = await native.exportAll();
      if (!uri) {
        Alert.alert(
          "No motion recordings yet",
          "Enable recording and run a workout to capture gyroscope and accelerometer data.",
        );
        return;
      }
      try {
        await shareAsync(uri, { mimeType: "application/x-ndjson" });
      } finally {
        try {
          const temp = new File(uri);
          if (temp.exists) temp.delete();
        } catch {
          /* Cache cleanup is best-effort. */
        }
      }
      await refresh();
    } catch {
      Alert.alert("Could not export motion data");
    }
  }, [refresh]);

  const clearData = useCallback(() => {
    if (!native) return;
    Alert.alert(
      "Clear motion recordings?",
      "Recorded gyroscope and accelerometer sessions will be deleted. Your workouts stay intact.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: () => void native.clear().then(refresh).catch(() => {}),
        },
      ],
    );
  }, [refresh]);

  const recording = enabled && activeWorkout;

  const settingsNode = native ? (
    <Group title="Motion data (Auto-start)">
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <Text style={s.item}>Record workout sensors</Text>
        <View
          style={{
            borderRadius: radius.pill,
            paddingHorizontal: space.sm,
            paddingVertical: 2,
            backgroundColor: recording
              ? color.successTint
              : enabled
                ? color.tint
                : color.control,
          }}
        >
          <Text
            style={{
              fontSize: size.micro,
              fontWeight: "700",
              color: recording ? color.success : enabled ? blue : color.muted,
            }}
          >
            {recording ? "Recording" : enabled ? "Ready" : "Off"}
          </Text>
        </View>
      </View>
      <Text style={s.meta}>
        Captures 20 Hz gyroscope & accelerometer feeds with set start, rest, and
        screen events during workouts to learn automatic set start.
      </Text>
      {stats && (stats.sessions > 0 || stats.recording) && (
        <Text style={[s.meta, { color: color.ink, fontWeight: "600" }]}>
          {stats.recording
            ? `Active · ${stats.samples} ${stats.samples === 1 ? "sample" : "samples"} · ${stats.events} ${stats.events === 1 ? "event" : "events"} (${stats.sensors.join(", ") || "sensors"})`
            : `${stats.sessions} ${stats.sessions === 1 ? "recording" : "recordings"} · ${formatBytes(stats.totalBytes)} saved`}
        </Text>
      )}
      <Button
        compact
        tone={enabled ? "soft" : "primary"}
        icon={enabled ? "stop-circle-outline" : "radio-button-on-outline"}
        label={enabled ? "Stop motion recording" : "Enable motion recording"}
        onPress={() => toggle(!enabled)}
      />
      <View style={s.row}>
        <Button
          fill
          compact
          icon="share-outline"
          label="Export motion data"
          onPress={() => void exportData()}
        />
        <Button
          fill
          compact
          tone="danger"
          icon="trash-outline"
          label="Clear recordings"
          disabled={!stats?.sessions}
          onPress={clearData}
        />
      </View>
    </Group>
  ) : null;

  return { enabled, recording, settingsNode };
}
