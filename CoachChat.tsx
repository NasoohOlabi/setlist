import { Attachments, useCapture, type Media } from "./CoachMedia";
import { FocusVisual } from "./Focus";
import type { durableState } from "./runtime.ts";
import type { CoachProgress } from "./coachLink.ts";
import type { QuickQuestion } from "./localCoach.ts";
import { identifyGuide } from "./guides.ts";
import { ExerciseGuide } from "./Guide";
import { nowMs, subscribeClock } from "./pace.ts";
import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
  StyleSheet,
  Vibration,
} from "react-native";
import { Button, blue, ice, ink, muted, s } from "./ui";
import {
  intervalRows,
  widgetValue,
  type Delivery,
  type Plan,
  type Session,
  type Widget,
} from "./training";

export function formatMessageTime(at?: number, now = Date.now()) {
  if (at === undefined) return "Earlier";
  const date = new Date(at);
  const current = new Date(now);
  const time = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  const sameDay =
    date.getFullYear() === current.getFullYear() &&
    date.getMonth() === current.getMonth() &&
    date.getDate() === current.getDate();
  if (sameDay) return time;
  const day = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== current.getFullYear()
      ? { year: "numeric" }
      : {}),
  });
  return `${day} · ${time}`;
}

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
export function CoachHeader({
  model,
  pickModel,
  plan,
  session,
  resume,
  memory,
  newChat,
  busy,
}: {
  model: string;
  pickModel: () => void;
  plan?: Plan;
  session?: Session;
  resume: () => void;
  memory: () => void;
  newChat: () => void;
  busy: boolean;
}) {
  const step = plan?.steps.find((x) => x.id === session?.current);
  const review =
    session && (session.review || session.done.includes(session.current));
  const count = session?.sets[session.current]?.length ?? 0;
  return (
    <View
      style={{ paddingHorizontal: 14, paddingBottom: 4 }}
    >
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={"Coach model, " + model}
          onPress={pickModel}
          style={[s.row, { flex: 1, minHeight: 48, gap: 6 }]}
        >
          <Text style={s.h}>Coach</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text style={c.label}>{model}</Text>
            <Ionicons name="chevron-down" size={16} color={blue} />
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          accessibilityLabel="Memory"
          onPress={memory}
          style={c.button}
        >
          <Ionicons name="bookmarks-outline" size={21} color={blue} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          accessibilityLabel="New chat"
          onPress={newChat}
          style={c.button}
        >
          <Ionicons name="create-outline" size={23} color={blue} />
        </Pressable>
      </View>
      {plan && session && (
        <View
          style={[
            s.row,
            {
              backgroundColor: "white",
              borderRadius: 16,
              padding: 8,
              paddingLeft: 14,
            },
          ]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={c.meta} numberOfLines={1}>
              {review
                ? "Ready to review"
                : step?.kind === "sets"
                  ? "Set " + (count + 1) + " of " + step.target
                  : "Workout in progress"}
            </Text>
            <Text style={c.heading} numberOfLines={2}>
              {review ? plan.title : (step?.label ?? plan.title)}
            </Text>
          </View>
          <Button
            label={review ? "Review" : "Resume"}
            tone="primary"
            onPress={resume}
          />
        </View>
      )}
    </View>
  );
}

export function ChatIntro({
  empty,
  choose,
}: {
  empty: boolean;
  choose: (text: string) => void;
}) {
  return (
    <View style={{ gap: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Data sharing and API charges"
        hitSlop={8}
        style={[s.row, { alignSelf: "center", gap: 5, paddingVertical: 4 }]}
        onPress={() =>
          Alert.alert(
            "Data sharing and API charges",
            "Messages save on this phone first. Simple timers and questions about your current plan can work locally. Sending to Coach shares attached photos, dictated text, your profile, saved and automatically learned preferences, up to 10 chat messages, active workout and up to 36 relevant workout summaries through Kestrel to OpenAI. For reconnection Kestrel can keep request fragments and replies in memory for five minutes after completion. Coach may make a history lookup and one draft review. Interrupted sends retry up to four times while Coach is open. Each attempt can incur API charges.",
          )
        }
      >
        <Ionicons name="information-circle-outline" size={16} color={muted} />
        <Text style={c.meta}>Data sharing · API charges apply</Text>
      </Pressable>
      {empty && (
        <View style={{ marginTop: 30, gap: 16 }}>
          <Text style={[s.h, { fontSize: 22 }]}>
            What are you training today?
          </Text>
          <View
            style={{
              backgroundColor: "white",
              borderRadius: 16,
              paddingHorizontal: 14,
            }}
          >
            {[
              "Plan a strength workout",
              "Plan an endurance workout",
              "Plan a bodybuilding workout",
              "Help me pick my next exercise",
              "Log a finished workout",
            ].map((item, i) => (
              <Pressable
                key={item}
                accessibilityRole="button"
                onPress={() => choose(item)}
                style={[
                  s.row,
                  {
                    minHeight: 54,
                    borderTopWidth: i ? 1 : 0,
                    borderColor: ice,
                  },
                ]}
              >
                <Ionicons
                  name={
                    i === 0
                      ? "barbell-outline"
                      : i === 1
                        ? "compass-outline"
                        : "checkmark-circle-outline"
                  }
                  size={20}
                  color={blue}
                />
                <Text style={[c.body, { flex: 1 }]}>{item}</Text>
                <Ionicons
                  name="arrow-up-outline"
                  size={16}
                  color={blue}
                  style={{ transform: [{ rotate: "45deg" }] }}
                />
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

type ProgressStore = ReturnType<typeof durableState<CoachProgress | undefined>>;

// Keep provisional text on the Coach side, out of chat history and card logic.
export function CoachPreview({ progress }: { progress: ProgressStore }) {
  const update = React.useSyncExternalStore(progress.subscribe, progress.get);
  if (!update?.text) return null;
  return (
    <Text style={[s.text, { fontSize: 15, lineHeight: 21, paddingHorizontal: 4, paddingVertical: 5 }]}>
      {update.text}…
    </Text>
  );
}

const sendingLabels = {
  photo: "Reading photo…",
  thinking: "Sent · Coach is replying…",
  plan: "Building your workout…",
  review: "Checking the workout…",
};

const noClock = () => () => {};

export function DeliveryStatus({
  delivery,
  progress,
  offline,
  signedIn,
  blocked,
  edit,
  remove,
}: {
  delivery: Delivery;
  progress: ProgressStore;
  offline: boolean;
  signedIn: boolean;
  blocked: boolean;
  edit: (p: Delivery) => void;
  remove: (p: Delivery) => void;
}) {
  const failed = delivery.state === "failed" || blocked;
  const phase = React.useSyncExternalStore(progress.subscribe, () => progress.get()?.phase);
  const due = !failed && signedIn && !offline && delivery.state === "queued" && delivery.dueAt;
  const countdown = React.useSyncExternalStore(due ? subscribeClock : noClock,
    () => due ? Math.max(0, Math.ceil((due - Date.now()) / 1000)) : 0);
  function deliveryText() {
    if (blocked) return "Couldn’t save delivery status. Check phone storage.";
    if (failed) return delivery.error || "No reply received.";
    if (!signedIn) return "Sign in from Settings to send";
    if (delivery.state === "sending") {
      if (offline) return "Connection lost · Message saved";
      return phase ? sendingLabels[phase] : "Coach is replying…";
    }
    if (offline) return "Offline · Saved on this phone";
    if (!delivery.retries) return "Queued";
    return countdown ? "Retrying in " + countdown + "s" : "Reconnecting…";
  }
  return (
    <View style={[s.row, { justifyContent: "flex-end", gap: 4 }]}>
      <Text
        accessibilityLiveRegion={countdown ? "none" : "polite"}
        accessibilityLabel={delivery.state === "sending" && !blocked && !offline ? "Coach is replying" : undefined}
        style={[c.meta, { flexShrink: 1 }, failed && { color: "#94221F" }]}
      >
        {deliveryText()}
      </Text>
      {delivery.state === "failed" && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit unsent message"
          style={c.button}
          onPress={() => edit(delivery)}
        >
          <Ionicons name="pencil-outline" size={18} color={blue} />
        </Pressable>
      )}
      {(failed || ((!signedIn || offline) && delivery.state === "queued")) && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remove unsent message"
          style={c.button}
          onPress={() => remove(delivery)}
        >
          <Ionicons name="trash-outline" size={18} color={muted} />
        </Pressable>
      )}
    </View>
  );
}

function QuickActions({ choices, offline, timer }: {
  choices: QuickQuestion[]; offline: boolean; timer: (prompt: string) => void;
}) {
  const [selected, select] = useState<string>();
  const answer = choices.find(item => item.prompt === selected)?.answer;
  return (
    <View style={{ marginBottom: 6, gap: 6 }}>
      {answer && (
        <Text accessibilityLiveRegion="polite" style={[s.text, { textAlign: "center" }]}>{answer}</Text>
      )}
      <View style={[s.row, { flexWrap: "wrap", justifyContent: "center", gap: 6 }]}>
        <Ionicons name={offline ? "cloud-offline-outline" : "flash-outline"} size={17} color={muted} />
        {choices.map(({ label, prompt, answer }) => {
          const expanded = !!answer && selected === prompt;
          return (
            <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
              accessibilityState={answer ? { expanded } : undefined}
              accessibilityHint={answer ? "Show or hide the answer on this phone" : "Add a timer on this phone"}
              onPress={() => answer ? select(expanded ? undefined : prompt) : timer(prompt)}
              style={({ pressed }) => [c.shortcut, expanded && { backgroundColor: blue }, pressed && { opacity: 0.6 }]}>
              <Text style={[c.label, expanded && { color: "white" }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Composer({
  draft,
  draftMedia,
  send,
  shortcuts,
  offline,
  editing,
  cancelEdit,
  input,
}: {
  draft: ReturnType<typeof durableState<string>>;
  draftMedia: React.RefObject<Media>;
  send: (media: Media, shortcut?: string) => boolean;
  shortcuts: QuickQuestion[];
  offline: boolean;
  editing?: string;
  cancelEdit: () => void;
  input: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
}) {
  const question = React.useSyncExternalStore(draft.subscribe, draft.get);
  const [error, setError] = useState("");
  const capture = useCapture(
    draftMedia,
    words => draft.commit([draft.get().trim(), words].filter(Boolean).join(" ")),
    setError,
  );
  const busy = capture.listening || capture.picking;
  const enabled = !busy && (!!question.trim() || !!capture.media.photo);
  const [focused, focus] = useState(false);
  return (
    <View style={{ marginHorizontal: 10, marginBottom: 5 }}>
      {!editing && !busy && !question && !capture.media.photo && !capture.media.audio?.length && shortcuts.length > 0 && (
        <QuickActions choices={shortcuts} offline={offline} timer={prompt => send({}, prompt)} />
      )}
      {editing && (
        <View style={[s.row, { paddingHorizontal: 8, minHeight: 38 }]}>
          <Text style={[c.label, { flex: 1 }]} numberOfLines={1}>
            Editing {editing}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel plan edit"
            hitSlop={10}
            onPress={cancelEdit}
          >
            <Ionicons name="close" size={20} color={blue} />
          </Pressable>
        </View>
      )}
      <Attachments media={capture.media} remove={busy ? undefined : capture.remove} />
      {error && <Text style={s.sub}>{error}</Text>}
      {capture.listening && <Text numberOfLines={2} ellipsizeMode="head" style={s.sub}>{capture.partial || "Listening…"}</Text>}
      <View style={[c.dock, focused && { borderColor: blue }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Attach photo"
          disabled={busy} onPress={capture.photo} style={c.button}>
          <Ionicons name="image-outline" size={22} color={busy ? muted : blue} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={capture.listening ? "Stop listening" : "Voice message"}
          accessibilityHint="Hold to choose English or Arabic"
          disabled={capture.picking} onPress={capture.voice} onLongPress={capture.listening ? undefined : capture.language} style={c.button}>
          <Ionicons name={capture.listening ? "stop-circle" : "mic-outline"} size={24} color={capture.listening ? "#94221F" : blue} />
        </Pressable>
        <TextInput
          ref={input}
          multiline
          value={question}
          onChangeText={(text) => draft.commit(text)}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          accessibilityLabel="Ask Coach"
          placeholder={
            editing ? "What should change?" : "Message Coach…"
          }
          placeholderTextColor={muted}
          style={[
            c.body,
            {
              flex: 1,
              minHeight: 44,
              maxHeight: 112,
              paddingHorizontal: 4,
              paddingVertical: 9,
            },
          ]}
        />
        <View>
          <Pressable
            accessibilityLabel="Send"
            accessibilityRole="button"
            disabled={!enabled}
            onPress={() => {
              if (enabled && send(capture.media)) {
                capture.sent();
                setError("");
              }
            }}
            style={[
              c.button,
              {
                backgroundColor: enabled ? blue : ice,
                width: 44,
                height: 44,
                borderRadius: 22,
              },
            ]}
          >
            <Ionicons
              name="send"
              size={18}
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

function IntervalList({
  rows,
  edit,
}: {
  rows: ReturnType<typeof intervalRows>;
  edit?: (index: number, label: string, seconds: number) => void;
}) {
  const [draft, setDraft] = useState<{ index: number; label: string; seconds: string }>();
  const total = rows[rows.length - 1].end;
  return (
    <View style={{ gap: 2, marginVertical: 4 }}>
      {rows.map(({ start, end, label, completed, left }, index) => {
        if (edit && draft?.index === index) {
          const seconds = Number(draft.seconds);
          const max = 3600 - total + end - start;
          const valid = draft.label.trim() && /^\d+$/.test(draft.seconds) && seconds >= 1 && seconds <= max;
          return (
            <View key={start} style={{ backgroundColor: ice, padding: 8, gap: 6, borderRadius: 10 }}>
              <TextInput
                accessibilityLabel="Interval instruction"
                style={s.field}
                maxLength={80}
                value={draft.label}
                onChangeText={(label) => setDraft({ ...draft, label })}
              />
              <View style={s.row}>
                <TextInput
                  accessibilityLabel="Interval seconds"
                  keyboardType="number-pad"
                  style={[s.field, { flex: 1 }]}
                  value={draft.seconds}
                  onChangeText={(seconds) => setDraft({ ...draft, seconds })}
                />
                <Text style={s.sub}>sec</Text>
                <Button label="Cancel" onPress={() => setDraft(undefined)} />
                <Button label="Save" disabled={!valid} onPress={() => {
                  edit(index, draft.label.trim(), seconds);
                  setDraft(undefined);
                }} />
              </View>
              {!valid && <Text style={s.sub}>Enter an instruction and 1–{max} seconds.</Text>}
            </View>
          );
        }
        const active = left !== undefined;
        const next = rows[index - 1]?.left !== undefined;
        const color = active ? "white" : completed ? muted : ink;
        return (
          <View
            key={start}
            accessible={!edit}
            accessibilityState={{ selected: active }}
            accessibilityLiveRegion={active ? "polite" : "none"}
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
              {active ? "Now: " : next ? "Next: " : ""}
              {label}
            </Text>
            {edit && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit interval ${index + 1}`}
                hitSlop={4}
                style={{ minHeight: 36, justifyContent: "center" }}
                onPress={() => setDraft({ index, label, seconds: String(end - start) })}
              >
                <Text style={{ color: active ? "white" : blue, fontWeight: "700" }}>Edit</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

export function PlanCard({
  manual,
  archived,
  loads,
  plan,
  reply, at, showTime, onToggleTime,
  edit,
  canBreakDown,
  track,
  live,
  historyOnly = false,
  disabled,
}: {
  plan: Plan;
  manual?: () => void;
  archived?: boolean;
  loads?: Record<string, number | null>;
  reply: string;
  at?: number; showTime?: boolean; onToggleTime?: () => void;
  edit: (item?: string) => void;
  canBreakDown: boolean;
  live: boolean;
  historyOnly?: boolean;
  track: (index?: number) => void;
  disabled: boolean;
}) {
  const [expanded, toggle] = useState(false);
  const [details, showDetails] = useState(false);
  const hasNotes = plan.steps.some((step) => step.details);
  const sets = plan.steps.reduce(
    (n, step) => n + (step.kind === "sets" ? (step.target ?? 0) : 0),
    0,
  );
  return (
    <View style={c.card}>
      <Text selectable style={c.body}>
        <Text onPress={onToggleTime}>{reply}</Text>
        {showTime && <Text style={s.sub}> {formatMessageTime(at)}</Text>}
      </Text>
      <View style={[s.row, { gap: 6 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={(expanded ? "Collapse" : "Expand") + " workout, " + plan.title}
          onPress={() => toggle(!expanded)}
          style={[s.row, { minHeight: 48, flex: 1, gap: 4 }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={c.heading}>{plan.title}</Text>
            <Text style={c.meta}>
              {live ? "In progress · " : archived ? "Past workout · " : ""}
              {plan.date &&
                new Date(plan.date + "T12:00:00").toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                }) + " · "}
              {plan.steps.length} {plan.steps.length === 1 ? "exercise" : "exercises"}
              {sets > 0 && " · " + sets + (sets === 1 ? " set" : " sets")}
            </Text>
          </View>
          <Ionicons name={expanded ? "chevron-up" : "chevron-down"} color={blue} size={20} />
        </Pressable>
        {expanded && hasNotes && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: details }}
            accessibilityLabel={details ? "Hide coaching notes" : "Show coaching notes"}
            onPress={() => showDetails(!details)}
            style={{
              minHeight: 44,
              minWidth: 48,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={c.label}>{details ? "Hide notes" : "Notes"}</Text>
          </Pressable>
        )}
      </View>
      {expanded && (
        <View>
          {plan.steps.map((step, index) => (
            <View key={index} style={c.step}>
              <View style={[s.row, { gap: 2 }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint="Open a tracker for this exercise"
                  disabled={disabled || historyOnly}
                  onPress={() => track(index)}
                  style={({ pressed }) => [
                    { flex: 1, minHeight: 44, justifyContent: "center" },
                    pressed && { backgroundColor: ice },
                  ]}
                >
                  <View style={s.row}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={[s.text, { fontWeight: "700" }]}>{step.label}</Text>
                      <Text style={c.label}>
                        {targetLabel(step)}
                        {step.id && loads?.[step.id] != null
                          ? " / " + loads[step.id] + " kg" + (step.assisted ? " assist" : "")
                          : step.kind !== "timer" && step.kg != null
                            ? " · Suggested " + step.kg + " kg" + (step.assisted ? " assist" : "")
                            : ""}
                      </Text>
                    </View>
                  </View>
                </Pressable>
                <ExerciseGuide {...step} compact />
              </View>
              {step.intervals && <IntervalList rows={intervalRows(step.intervals)} />}
              {details && !!step.details && (
                <Text style={[c.meta, { marginTop: 4 }]}>{step.details}</Text>
              )}
              {!historyOnly && step.kind === "timer" && !step.intervals && (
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
      {!historyOnly && (
        <View style={[s.row, { flexWrap: "wrap", gap: 6 }]}>
          {!live && (
            <Action primary label="Start workout" disabled={disabled} run={() => track()} />
          )}
          {!live && manual && (
            <Action label="Edit" hint="Edit manually" disabled={false} run={manual} />
          )}
          {(expanded || live) && (
            <Action label="Ask Coach to edit" disabled={disabled} run={() => edit()} />
          )}
        </View>
      )}
    </View>
  );
}

export function WidgetCard({
  widget: w,
  actions,
  focus = false,
  update,
  disabled,
}: {
  widget: Widget;
  actions?: React.ReactNode;
  focus?: boolean;
  update: (w: Widget) => void;
  disabled: boolean;
}) {
  const [, tick] = useState(0);
  const [reps, setReps] = useState("");
  const guide = focus ? identifyGuide(w.label, false, w.guideId) : undefined;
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
  const details = focus
    ? w.details?.replace(/\bkeep your hands and feet warm[.!]?/gi, "").trim()
    : w.details;
  const editInterval = (index: number, label: string, seconds: number) => {
    const intervals = w.intervals!.map((part, i) => i === index ? { label, seconds } : part);
    const delta = seconds - w.intervals![index].seconds;
    const next = { ...w, intervals, target: w.target! + delta };
    if (!idle && delta) {
      const remaining = widgetValue(w);
      next.value = remaining ? Math.max(0, remaining + delta) : 0;
      next.until = w.until && next.value ? w.until + delta * 1000 : undefined;
    }
    update(next);
  };
  const current = rows?.find((row) => row.left !== undefined);
  const step = timer ? 15 : 1;
  const change = (delta: number) =>
    update({
      ...w,
      target: Math.max(1, Math.min(3600, (w.target ?? 0) + delta)),
    });
  const timerControl = timer && !done && (
    <Action
      primary
      disabled={disabled}
      label={running ? "Pause" : idle ? "Start" : "Resume"}
      run={() =>
        update(
          running
            ? { ...w, until: undefined, value: widgetValue(w) }
            : { ...w, until: nowMs() + value * 1000 },
        )
      }
    />
  );
  const fraction =
    w.target === null ? 0 : timer ? 1 - value / w.target : value / w.target;
  return (
    <View
      style={[
        c.card,
        focus && {
          backgroundColor: "#141519",
          marginHorizontal: -10,
          borderRadius: 24,
          padding: 14,
        },
      ]}
    >
      <View style={[s.row, !!actions && { flexWrap: "wrap" }]}>
        <Text
          style={[
            c.heading,
            actions ? { flexBasis: 140, flexGrow: 1 } : { flex: 1 },
            focus && { color: "white", fontSize: 21, fontStyle: "italic" },
          ]}
        >
          {w.label}
        </Text>
        {actions}
        <Text
          accessibilityLiveRegion="polite"
          style={[c.label, focus && { color: "#ffcf38" }]}
        >
          {done
            ? "Complete"
            : running
              ? "Running"
              : timer && !idle
                ? "Paused"
                : unit}
        </Text>
      </View>
      {guide && <FocusVisual id={guide} />}
      {!guide && <ExerciseGuide {...w} />}
      {!!details && (
        <Text style={[s.sub, focus && { color: "white" }]}>{details}</Text>
      )}
      {rows && (
        <IntervalList rows={rows} edit={focus && !disabled ? editInterval : undefined} />
      )}
      <View style={c.row}>
        <View style={{ marginRight: "auto" }}>
          {rows && (
            <Text style={[s.sub, focus && { color: "white" }]}>Total left</Text>
          )}
          <Text style={[c.number, focus && { color: "#ffcf38" }]}>
            {timer
              ? clock(value)
              : open
                ? value + " reps"
                : value + " / " + w.target}
          </Text>
        </View>
        {current?.left !== undefined && (
          <View>
            <Text style={[s.sub, focus && { color: "white" }]}>
              Interval left
            </Text>
            <Text style={[c.number, { color: focus ? "white" : blue }]}>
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
        {idle && timerControl}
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
      {!open && !idle && (
        <View style={{ backgroundColor: ice, height: 6, borderRadius: 3 }}>
          <View
            style={{
              height: 6,
              borderRadius: 3,
              backgroundColor: focus ? "#ffcf38" : blue,
              width: `${Math.max(0, Math.min(1, fraction)) * 100}%`,
            }}
          />
        </View>
      )}
      {(!timer || !idle) && (
        <View style={c.row}>
          {timer ? (
            <>
              {timerControl}
              {!done && (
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
              {!idle && (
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
              )}
            </>
          )}
          {!idle && (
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
          )}
        </View>
      )}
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
    paddingVertical: 3,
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
    padding: 13,
    borderRadius: 16,
    borderTopLeftRadius: 5,
    backgroundColor: "white",
    gap: 9,
  },
  label: { fontSize: 14, fontWeight: "600", color: blue },
  shortcut: { backgroundColor: ice, paddingHorizontal: 12, minHeight: 40, justifyContent: "center", borderRadius: 20 },
  number: {
    fontSize: 29,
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
  body: { fontSize: 15, lineHeight: 21, color: ink },
  meta: { fontSize: 13, lineHeight: 18, color: muted },
  heading: { fontSize: 17, fontWeight: "700", color: ink },
  dock: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "white",
    borderColor: "#D6DEEE",
    borderWidth: 1,
    borderRadius: 26,
    padding: 2,
    gap: 0,
  },
});
