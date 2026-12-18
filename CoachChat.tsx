import React, { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View, StyleSheet } from "react-native";
import { blue, ice, ink, muted, s } from "./ui";
import { widgetValue, type Widget } from "./training";

const presets: Widget[] = [
  { kind: "timer", label: "Timer", target: 60 },
  { kind: "counter", label: "Counter", target: 10 },
  { kind: "sets", label: "Sets", target: 3 },
];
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
  add,
}: {
  question: string;
  ask: (v: string) => void;
  busy: boolean;
  send: () => void;
  add: (w: Widget) => void;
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
            { minHeight: 46, maxHeight: 112, paddingHorizontal: 6 },
          ]}
        />
        <View style={[c.row, { gap: 5, paddingRight: 52 }]}>
          {presets.map((w) => (
            <Action
              key={w.kind}
              label={w.label}
              hint={"Add " + w.label}
              disabled={busy}
              run={() => add(w)}
            />
          ))}
        </View>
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
            <Text style={{ fontSize: 24, color: enabled ? "white" : muted }}>
              ↑
            </Text>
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
  const timer = w.kind === "timer",
    value = widgetValue(w),
    running = !!w.until && value > 0;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((t) => t + 1), 500);
    return () => clearInterval(id);
  }, [running]);
  const done = timer ? value === 0 : value === w.target;
  const unit = timer ? "Timer" : w.kind === "sets" ? "Sets" : "Reps";
  const idle = !w.until && w.value === undefined;
  const step = timer ? 15 : 1;
  const change = (delta: number) =>
    update({ ...w, target: Math.max(1, Math.min(3600, w.target + delta)) });
  const fraction = timer ? 1 - value / w.target : value / w.target;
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
            : value + " / " + w.target}
        </Text>
        {idle && (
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
      <View style={{ backgroundColor: ice, height: 6, borderRadius: 3 }}>
        <View
          style={{
            height: 6,
            borderRadius: 3,
            backgroundColor: blue,
            width: `${fraction * 100}%`,
          }}
        />
      </View>
      <View style={c.row}>
        {timer ? (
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
        ) : (
          <>
            <Action
              primary
              disabled={disabled || done}
              label={w.kind === "sets" ? "Complete set" : "+1 rep"}
              run={() => update({ ...w, value: value + 1 })}
            />
            <Action
              label="Undo"
              disabled={disabled || !value}
              run={() => update({ ...w, value: value - 1 })}
            />
          </>
        )}
        <Action
          label="Reset"
          disabled={disabled || idle}
          run={() => update({ ...w, value: undefined, until: undefined })}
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
