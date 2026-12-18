import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useState } from "react";
import {
  Pressable,
  Text,
  TextInput,
  View,
  StyleSheet,
  Vibration,
} from "react-native";
import { blue, ice, ink, muted, s } from "./ui";
import { widgetValue, type Widget } from "./training";

function Action({
  label,
  run,
  disabled,
  primary = false,
  hint,
}: {
  label: string;
  run: () => void;
  disabled: boolean;
  primary?: boolean;
  hint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ?? label}
      disabled={disabled}
      onPress={run}
      style={({ pressed }) => [
        c.button,
        {
          backgroundColor: primary ? blue : ice,
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={{ color: primary ? "white" : blue, fontWeight: "800" }}>
        {label}
      </Text>
    </Pressable>
  );
}
export function Composer({
  question,
  ask,
  busy,
  send,
}: {
  question: string;
  ask: (v: string) => void;
  busy: boolean;
  send: () => void;
}) {
  const enabled = !busy && !!question.trim();
  const [focused, focus] = useState(false);
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 8 }}>
      <View style={c.tab}>
        <View
          style={{
            width: 8,
            height: 8,
            backgroundColor: blue,
            borderRadius: 4,
          }}
        />
        <Text style={c.label}>{busy ? "Thinking…" : "Coach"}</Text>
        <View
          style={{
            position: "absolute",
            bottom: 0,
            right: -16,
            width: 16,
            height: 16,
            backgroundColor: "white",
          }}
        >
          <View
            style={{
              flex: 1,
              borderBottomLeftRadius: 16,
              backgroundColor: paper,
            }}
          />
        </View>
      </View>
      <View style={[c.dock, focused && { borderBottomColor: blue }]}>
        <TextInput
          multiline
          editable={!busy}
          value={question}
          onChangeText={ask}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          accessibilityLabel="Ask Coach"
          placeholder="Ask or log a workout…"
          placeholderTextColor={muted}
          style={[
            s.text,
            { minHeight: 46, maxHeight: 112, paddingLeft: 6, paddingRight: 56 },
          ]}
        />
        <View style={c.notch}>
          <Pressable
            accessibilityLabel="Send"
            accessibilityRole="button"
            disabled={!enabled}
            onPress={send}
            style={[
              c.button,
              {
                backgroundColor: enabled ? blue : ice,
                width: 48,
                height: 48,
                borderRadius: 24,
              },
            ]}
          >
            <Ionicons
              name="send"
              size={21}
              color={enabled ? "white" : muted}
              style={{ marginLeft: 2 }}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
export function WidgetCard({
  widget: w,
  update,
  disabled,
}: {
  widget: Widget;
  update: (w: Widget) => void;
  disabled: boolean;
}) {
  const [, tick] = useState(0);
  const [reps, setReps] = useState("");
  const timer = w.kind === "timer",
    value = widgetValue(w),
    running = !!w.until && value > 0;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((t) => t + 1), 500);
    return () => clearInterval(id);
  }, [running]);
  const open = w.target === null;
  const done = timer ? value === 0 : open ? !!w.finished : value === w.target;
  const unit = timer ? "Timer" : w.kind === "sets" ? "Sets" : "Reps";
  const idle = !w.until && w.value === undefined;
  const step = timer ? 15 : 1;
  const change = (delta: number) =>
    update({
      ...w,
      target: Math.max(1, Math.min(3600, (w.target ?? 0) + delta)),
    });
  const fraction =
    w.target === null ? 0 : timer ? 1 - value / w.target : value / w.target;
  return (
    <View style={c.card}>
      <View style={s.row}>
        <Text style={[s.h, { flex: 1 }]}>{w.label}</Text>
        <Text accessibilityLiveRegion="polite" style={c.label}>
          {done ? "Complete" : running ? "Running" : unit}
        </Text>
      </View>
      <View style={c.row}>
        <Text style={c.number}>
          {timer
            ? Math.floor(value / 60) + ":" + String(value % 60).padStart(2, "0")
            : open
              ? value + " reps"
              : value + " / " + w.target}
        </Text>
        {idle && !open && (
          <View style={s.row}>
            <Action
              label={timer ? "−15s" : "−"}
              hint={"Decrease " + unit + " target"}
              disabled={disabled || w.target === 1}
              run={() => change(-step)}
            />
            <Action
              label={timer ? "+15s" : "+"}
              hint={"Increase " + unit + " target"}
              disabled={disabled || w.target === 3600}
              run={() => change(step)}
            />
          </View>
        )}
      </View>
      {w.kind === "sets" && (
        <View style={c.row}>
          <Text style={s.sub}>Reps this set</Text>
          <TextInput
            accessibilityLabel="Reps this set"
            keyboardType="number-pad"
            maxLength={5}
            editable={!disabled && !done}
            value={reps}
            onChangeText={(text) => {
              if (/^\d{0,5}$/.test(text)) setReps(text);
            }}
            placeholder={w.repsPerSet ? String(w.repsPerSet) : "Reps"}
            placeholderTextColor={muted}
            style={[
              s.text,
              {
                minWidth: 80,
                backgroundColor: ice,
                paddingHorizontal: 14,
                borderRadius: 12,
                minHeight: 46,
              },
            ]}
          />
          <Text style={s.sub}>
            {(w.setReps ?? [])
              .map((n, i) => `${i + 1}: ${n ?? "?"}`)
              .join("  ")}
          </Text>
        </View>
      )}
      {open && !done && w.kind !== "sets" && (
        <View style={c.row}>
          <Text style={s.sub}>Enter reps</Text>
          <TextInput
            accessibilityLabel="Rep count"
            keyboardType="number-pad"
            maxLength={5}
            editable={!disabled}
            style={[
              s.text,
              {
                minWidth: 100,
                backgroundColor: ice,
                paddingHorizontal: 14,
                borderRadius: 12,
                minHeight: 46,
              },
            ]}
            placeholder="0"
            placeholderTextColor={muted}
            selectTextOnFocus
            value={value ? String(value) : ""}
            onChangeText={(text) => {
              if (/^\d{0,5}$/.test(text)) update({ ...w, value: Number(text) });
            }}
          />
        </View>
      )}
      {!open && (
        <View style={{ backgroundColor: ice, height: 6, borderRadius: 3 }}>
          <View
            style={{
              height: 6,
              borderRadius: 3,
              backgroundColor: blue,
              width: `${Math.max(0, Math.min(1, fraction)) * 100}%`,
            }}
          />
        </View>
      )}
      <View style={c.row}>
        {timer ? (
          <>
            <Action
              primary
              disabled={disabled || done}
              label={running ? "Pause" : idle ? "Start" : "Resume"}
              run={() =>
                update(
                  running
                    ? { ...w, until: undefined, value: widgetValue(w) }
                    : { ...w, until: Date.now() + value * 1000 },
                )
              }
            />
            {!idle && !done && (
              <>
                <Action
                  label="?15s"
                  disabled={disabled}
                  run={() => {
                    const next = Math.max(1, value - 15);
                    update({
                      ...w,
                      until:
                        running && next ? Date.now() + next * 1000 : undefined,
                      value: next,
                    });
                  }}
                />
                <Action
                  label="+15s"
                  disabled={disabled}
                  run={() => {
                    const next = Math.min(3600, value + 15);
                    update({
                      ...w,
                      until: running ? Date.now() + next * 1000 : undefined,
                      value: next,
                    });
                  }}
                />
              </>
            )}
            {!idle && (
              <Action
                label={done ? "Repeat" : "Restart"}
                disabled={disabled}
                run={() =>
                  update({
                    ...w,
                    value: w.target ?? 0,
                    until: Date.now() + (w.target ?? 0) * 1000,
                  })
                }
              />
            )}
          </>
        ) : (
          <>
            <Action
              primary
              disabled={disabled || done || value >= 99999}
              label={w.kind === "sets" ? "Complete set" : "+1 rep"}
              run={() => {
                Vibration.vibrate(
                  value + 1 === w.target ? [0, 35, 60, 55] : 30,
                );
                update({
                  ...w,
                  value: value + 1,
                  ...(w.kind === "sets"
                    ? {
                        setReps: [
                          ...Array.from(
                            { length: value },
                            (_, i) => w.setReps?.[i] ?? null,
                          ),
                          reps ? Number(reps) : (w.repsPerSet ?? null),
                        ],
                      }
                    : {}),
                });
                setReps("");
              }}
            />
            {open && (
              <Action
                label={done ? "Edit" : "Finish set"}
                disabled={disabled || !value}
                run={() => {
                  if (!done) Vibration.vibrate([0, 35, 60, 55]);
                  update({ ...w, finished: !done });
                }}
              />
            )}
            <Action
              label="Undo"
              disabled={disabled || !value || (open && done)}
              run={() =>
                update({
                  ...w,
                  value: value - 1,
                  ...(w.kind === "sets"
                    ? { setReps: (w.setReps ?? []).slice(0, -1) }
                    : {}),
                })
              }
            />
          </>
        )}
        <Action
          label="Reset"
          disabled={disabled || idle}
          run={() =>
            update({
              ...w,
              value: undefined,
              until: undefined,
              finished: undefined,
              setReps: undefined,
            })
          }
        />
      </View>
    </View>
  );
}
const paper = "#F4F7FF";
const c = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  card: {
    padding: 16,
    borderRadius: 22,
    borderTopLeftRadius: 5,
    backgroundColor: "white",
    gap: 14,
  },
  label: { fontSize: 14, fontWeight: "800", color: blue },
  number: {
    fontSize: 34,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
    color: ink,
    marginRight: "auto",
  },
  button: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
  },
  tab: {
    flexDirection: "row",
    alignSelf: "flex-start",
    alignItems: "center",
    gap: 8,
    backgroundColor: "white",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  dock: {
    backgroundColor: "white",
    borderRadius: 24,
    borderTopLeftRadius: 0,
    padding: 10,
    borderBottomWidth: 2,
    borderBottomColor: ice,
    gap: 5,
  },
  notch: {
    position: "absolute",
    bottom: -3,
    right: -2,
    padding: 5,
    borderRadius: 32,
    backgroundColor: paper,
  },
});
