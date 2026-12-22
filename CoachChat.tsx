import { nowMs, subscribeClock } from "./pace.ts";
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
import { intervalRows, widgetValue, type Plan, type Widget } from "./training";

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
  editing,
  cancelEdit,
  input,
}: {
  question: string;
  ask: (v: string) => void;
  busy: boolean;
  send: () => void;
  editing?: string;
  cancelEdit: () => void;
  input: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
}) {
  const enabled = !!question.trim();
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
        <Text style={[c.label, { flexShrink: 1 }]} numberOfLines={1}>
          {busy ? "Thinking…" : editing ? "Editing " + editing : "Coach"}
        </Text>
        {editing && !busy && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel plan edit"
            hitSlop={10}
            onPress={cancelEdit}
          >
            <Ionicons name="close" size={20} color={blue} />
          </Pressable>
        )}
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
          ref={input}
          multiline
          value={question}
          onChangeText={ask}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          accessibilityLabel="Ask Coach"
          placeholder={
            editing ? "What should change?" : "Ask or log a workout…"
          }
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
function targetLabel({ kind, target, repsPerSet }: Widget) {
  if (target === null) return "Open reps";
  if (kind === "counter") return target === 1 ? "1 rep" : target + " reps";
  if (kind === "sets")
    return repsPerSet
      ? target + " × " + repsPerSet + " reps"
      : target === 1
        ? "1 set"
        : target + " sets";
  const minutes = Math.floor(target / 60);
  const seconds = target % 60;
  return [minutes && minutes + " min", seconds && seconds + " sec"]
    .filter(Boolean)
    .join(" ");
}

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function IntervalList({ rows }: { rows: ReturnType<typeof intervalRows> }) {
  return (
    <View style={{ gap: 2, marginVertical: 4 }}>
      {rows.map(({ start, end, label, completed, left }) => {
        const active = left !== undefined;
        const color = active ? "white" : completed ? muted : ink;
        return (
          <View
            key={start}
            accessible
            accessibilityState={{ selected: active }}
            style={[s.row, c.interval, active && { backgroundColor: blue }]}
          >
            <Ionicons
              name={
                completed ? "checkmark" : active ? "play" : "ellipse-outline"
              }
              color={active ? "white" : blue}
              size={13}
            />
            <Text style={[c.range, { color: active ? "white" : muted }]}>
              {clock(start)}–{clock(end)}
            </Text>
            <Text style={[s.text, { flex: 1, color, fontWeight: "700" }]}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function PlanCard({
  loads,
  plan,
  reply,
  edit,
  canBreakDown,
  track,
  live,
  disabled,
}: {
  plan: Plan;
  loads?: Record<string, number | null>;
  reply: string;
  edit: (item?: string) => void;
  canBreakDown: boolean;
  live: boolean;
  track: (widget?: Widget) => void;
  disabled: boolean;
}) {
  const [expanded, toggle] = useState(false);
  return (
    <View style={c.card}>
      <Text selectable style={s.text}>
        {reply}
      </Text>
      <View style={s.row}>
        <View style={{ flex: 1, gap: 4 }}>
          {plan.date && (
            <Text style={c.label}>
              {new Date(plan.date + "T12:00:00").toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
              })}
            </Text>
          )}
          <Text style={s.h}>{plan.title}</Text>
        </View>
        <Action label="Edit plan" disabled={disabled} run={() => edit()} />
      </View>
      <Action
        disabled={disabled}
        label={
          (expanded ? "Collapse" : "Expand") +
          " · " +
          plan.steps.length +
          " exercises"
        }
        run={() => toggle(!expanded)}
      />
      <Action
        primary
        disabled={disabled}
        label={live ? "Resume workout" : "Start workout"}
        run={() => track()}
      />
      {expanded && (
        <View>
          {plan.steps.map((step, index) => (
            <View key={index} style={c.step}>
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Open a tracker for this exercise"
                disabled={disabled}
                onPress={() => track(step)}
                style={({ pressed }) => [pressed && { backgroundColor: ice }]}
              >
                <View style={s.row}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={[s.text, { fontWeight: "700" }]}>
                      {step.label}
                    </Text>
                    <Text style={c.label}>
                      {targetLabel(step)}
                      {step.id && loads?.[step.id] != null
                        ? " / " +
                          loads[step.id] +
                          " kg" +
                          (step.assisted ? " assist" : "")
                        : step.kind !== "timer" && step.kg != null
                          ? " / Suggested " +
                            step.kg +
                            " kg" +
                            (step.assisted ? " assist" : "")
                          : ""}
                    </Text>
                  </View>
                  <Ionicons
                    name={
                      step.kind === "timer"
                        ? "timer-outline"
                        : "barbell-outline"
                    }
                    size={22}
                    color={blue}
                  />
                </View>
                {step.intervals && (
                  <IntervalList rows={intervalRows(step.intervals)} />
                )}
                {!!step.details && (
                  <Text style={[s.sub, { marginTop: 4 }]}>{step.details}</Text>
                )}
              </Pressable>
              {step.kind === "timer" && !step.intervals && (
                <View style={{ alignSelf: "flex-start", marginTop: 8 }}>
                  <Action
                    label="Break down"
                    hint={"Break down " + step.label}
                    disabled={disabled || !canBreakDown}
                    run={() => edit(step.label)}
                  />
                </View>
              )}
            </View>
          ))}
        </View>
      )}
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
    return subscribeClock(() => tick((t) => t + 1));
  }, [running]);
  const open = w.target === null;
  const done = timer ? value === 0 : open ? !!w.finished : value === w.target;
  const unit = timer ? "Timer" : w.kind === "sets" ? "Sets" : "Reps";
  const idle = !w.until && w.value === undefined;
  const rows =
    w.intervals && intervalRows(w.intervals, idle ? undefined : value);
  const current = rows?.find((row) => row.left !== undefined);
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
          {done
            ? "Complete"
            : running
              ? "Running"
              : timer && !idle
                ? "Paused"
                : unit}
        </Text>
      </View>
      {!!w.details && <Text style={s.sub}>{w.details}</Text>}
      {rows && <IntervalList rows={rows} />}
      <View style={c.row}>
        <View style={{ marginRight: "auto" }}>
          {rows && <Text style={s.sub}>Total left</Text>}
          <Text style={c.number}>
            {timer
              ? clock(value)
              : open
                ? value + " reps"
                : value + " / " + w.target}
          </Text>
        </View>
        {current?.left !== undefined && (
          <View>
            <Text style={s.sub}>Interval left</Text>
            <Text style={[c.number, { color: blue }]}>
              {clock(current.left)}
            </Text>
          </View>
        )}
        {idle && !open && !rows && (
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
                    : { ...w, until: nowMs() + value * 1000 },
                )
              }
            />
            {!idle && !done && (
              <>
                <Action
                  label="−15s"
                  disabled={disabled}
                  run={() => {
                    const next = Math.max(1, value - 15);
                    update({
                      ...w,
                      until:
                        running && next ? nowMs() + next * 1000 : undefined,
                      value: next,
                    });
                  }}
                />
                <Action
                  label="+15s"
                  disabled={disabled || (!!rows && value >= (w.target ?? 0))}
                  run={() => {
                    const next = Math.min(
                      rows ? (w.target ?? 0) : 3600,
                      value + 15,
                    );
                    update({
                      ...w,
                      until: running ? nowMs() + next * 1000 : undefined,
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
                    until: nowMs() + (w.target ?? 0) * 1000,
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
  interval: {
    backgroundColor: paper,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 7,
  },
  range: {
    fontSize: 14,
    fontVariant: ["tabular-nums"],
    minWidth: 96,
  },
  step: {
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: ice,
  },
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
