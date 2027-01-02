import type { TextInput as NativeInput } from "react-native";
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
import { Alert, Animated, Easing, ScrollView, Text, View, StyleSheet, Vibration } from "react-native";
import {
  useReducedMotion,
  IconButton,
  Progress,
  Group,
  Button,
  Input,
  Pressable,
  s,
  blue,
  ice,
  ink,
  muted,
  color,
  size,
  space,
  radius,
} from "./ui";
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
      style={{
        paddingHorizontal: space.page,
        paddingBottom: space.xs,
        gap: space.xs,
      }}
    >
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={"Coach model, " + model}
          onPress={pickModel}
          style={[
            s.row,
            { flex: 1, justifyContent: "flex-start", flexWrap: "wrap" },
          ]}
        >
          <Text accessibilityRole="header" style={s.h}>
            Coach
          </Text>
          <View
            style={[
              s.row,
              {
                gap: space.xs,
                backgroundColor: ice,
                paddingHorizontal: space.sm,
                paddingVertical: space.xs,
                borderRadius: radius.pill,
              },
            ]}
          >
            <Text style={[s.label, { fontSize: size.caption }]}>{model}</Text>
            <Ionicons name="chevron-down" size={14} color={blue} />
          </View>
        </Pressable>
        <IconButton
          icon="bookmarks-outline"
          disabled={busy}
          accessibilityLabel="Memory"
          onPress={memory}
        />
        <IconButton
          icon="create-outline"
          disabled={busy}
          accessibilityLabel="New chat"
          onPress={newChat}
        />
      </View>
      {plan && session && (
        <View
          style={[
            s.row,
            {
              backgroundColor: color.live,
              borderRadius: radius.medium,
              padding: space.xs,
              paddingLeft: space.md,
            },
          ]}
        >
          <View style={{ flex: 1, gap: 1 }}>
            <Text
              style={{
                color: color.accent,
                fontSize: size.micro,
                fontWeight: "700",
              }}
              numberOfLines={1}
            >
              {review
                ? "Ready to review"
                : step?.kind === "sets"
                  ? "Set " + (count + 1) + " of " + step.target
                  : "Workout in progress"}
            </Text>
            <Text style={s.white} numberOfLines={1}>
              {review ? plan.title : (step?.label ?? plan.title)}
            </Text>
          </View>
          <Button
            compact
            label={review ? "Review" : "Resume"}
            tone="focus"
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
  const info = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Data sharing and API charges"
      hitSlop={8}
      style={[
        s.row,
        { alignSelf: "center", gap: space.xs, paddingVertical: 0 },
      ]}
      onPress={() =>
        Alert.alert(
          "Data sharing and API charges",
          "Messages save on this phone first. Simple timers and questions about your current plan can work locally. Sending to Coach shares attached photos, dictated text, your profile, saved and automatically learned preferences, up to 10 chat messages, active workout and up to 36 relevant workout summaries through Kestrel to OpenAI. For reconnection Kestrel can keep request fragments and replies in memory for five minutes after completion. Coach may make a history lookup and one draft review. Interrupted sends retry up to four times while Coach is open. Each attempt can incur API charges.",
        )
      }
    >
      <Ionicons name="information-circle-outline" size={15} color={muted} />
      <Text style={s.meta}>Data sharing · API charges apply</Text>
    </Pressable>
  );
  if (!empty) return info;
  return (
    <View style={{ gap: space.sm, paddingTop: space.sm }}>
      <Group rows title="What are you training today?">
        {[
          "Plan a strength workout",
          "Plan an endurance workout",
          "Plan a bodybuilding workout",
          "Help me pick my next exercise",
          "Log a finished workout",
        ].map((item, i) => (
          <Button
            key={item}
            row
            label={item}
            onPress={() => choose(item)}
            icon={
              i === 0
                ? "barbell-outline"
                : i === 1
                  ? "speedometer-outline"
                  : i === 2
                    ? "body-outline"
                    : i === 3
                      ? "compass-outline"
                      : "journal-outline"
            }
          />
        ))}
      </Group>
      {info}
    </View>
  );
}

type ProgressStore = ReturnType<typeof durableState<CoachProgress | undefined>>;

const thinking = ["Thinking it over", "Weighing options", "Putting it together", "Still pondering"];
const phases = {
  photo: "Reading your photo",
  plan: "Building your workout",
  review: "Checking your workout",
};

function CoachLine({ children, preview = false }: React.PropsWithChildren<{ preview?: boolean }>) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(0.35));
  useEffect(() => {
    if (reduced) return;
    const fade = Animated.timing(opacity, {
      toValue: 1, duration: 180, useNativeDriver: true, isInteraction: false,
    });
    fade.start();
    return () => fade.stop();
  }, [opacity, reduced]);
  return (
    <Animated.View style={{ opacity: reduced ? 1 : opacity, flexShrink: 1 }}>
      <Text
        importantForAccessibility={preview ? "auto" : "no"}
        style={[s.sub, preview ? { color: ink, paddingHorizontal: space.xs, paddingVertical: 5 } : { minWidth: 130 }]}
      >
        {children}
      </Text>
    </Animated.View>
  );
}

function ThinkingBubble({ phase }: { phase: CoachProgress["phase"] }) {
  const reduced = useReducedMotion();
  const [wave] = useState(() => new Animated.Value(0));
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.timing(wave, {
      toValue: 1, duration: 1350, easing: Easing.linear,
      useNativeDriver: true, isInteraction: false,
    }));
    loop.start();
    return () => loop.stop();
  }, [wave, reduced]);
  useEffect(() => {
    if (reduced || phase !== "thinking") return;
    const timer = setInterval(() => setIndex(i => (i + 1) % thinking.length), 5400);
    return () => clearInterval(timer);
  }, [phase, reduced]);

  // Announce real phase changes only. The wave and rotating copy are decorative.
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={phase === "thinking" ? "Coach is replying" : phases[phase]}
      style={[s.row, {
        alignSelf: "flex-start", backgroundColor: color.surface,
        borderRadius: radius.medium, borderBottomLeftRadius: 4,
        paddingHorizontal: 13, paddingVertical: 8, gap: space.md,
      }]}
    >
      <View style={[s.row, { gap: space.xs }]} importantForAccessibility="no-hide-descendants">
        {[0, 0.13, 0.26].map(start => {
          const inputRange = [start, start + 0.18, start + 0.36];
          const pulse = (peak: number, rest: number) => wave.interpolate({
            inputRange, outputRange: [rest, peak, rest], extrapolate: "clamp",
          });
          return (
            <Animated.View key={start} style={{
              width: 6, height: 6, borderRadius: radius.pill, backgroundColor: blue,
              opacity: reduced ? 1 : pulse(1, 0.42),
              transform: [{ translateY: reduced ? 0 : pulse(-4, 0) }],
            }} />
          );
        })}
      </View>
      <CoachLine key={phase + index}>
        {phase === "thinking" ? thinking[index] : phases[phase]}
      </CoachLine>
    </View>
  );
}

// The first streamed words replace the indicator in the same slot. Neither
// provisional content nor animation state becomes part of the conversation.
function CoachPreview({ progress }: { progress: ProgressStore }) {
  const update = React.useSyncExternalStore(progress.subscribe, progress.get);
  if (!update?.text) return <ThinkingBubble phase={update?.phase ?? "thinking"} />;
  return <CoachLine preview>{update.text}…</CoachLine>;
}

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
  const due =
    !failed &&
    signedIn &&
    !offline &&
    delivery.state === "queued" &&
    delivery.dueAt;
  const countdown = React.useSyncExternalStore(
    due ? subscribeClock : noClock,
    () => (due ? Math.max(0, Math.ceil((due - Date.now()) / 1000)) : 0),
  );
  if (!failed && signedIn && !offline) {
    if (delivery.state === "sending") return <CoachPreview progress={progress} />;
    if (!delivery.retries) return null;
  }
  function deliveryText() {
    if (blocked) return "Couldn’t save delivery status. Check phone storage.";
    if (failed) return delivery.error || "No reply received.";
    if (!signedIn) return "Sign in from Settings to send";
    if (delivery.state === "sending") return "Connection lost · Message saved";
    if (offline) return "Offline · Saved on this phone";
    return countdown ? "Retrying in " + countdown + "s" : "Reconnecting…";
  }
  return (
    <View style={[s.row, { alignSelf: "flex-start", gap: space.xs }]}>
      <Text
        accessibilityLiveRegion={countdown ? "none" : "polite"}
        style={[s.meta, { flexShrink: 1 }, failed && { color: color.danger }]}
      >
        {deliveryText()}
      </Text>
      {delivery.state === "failed" && (
        <IconButton
          icon="pencil-outline"
          accessibilityLabel="Edit unsent message"
          onPress={() => edit(delivery)}
        />
      )}
      {(failed || ((!signedIn || offline) && delivery.state === "queued")) && (
        <IconButton
          icon="trash-outline"
          tone="muted"
          accessibilityLabel="Remove unsent message"
          onPress={() => remove(delivery)}
        />
      )}
    </View>
  );
}

function QuickActions({
  choices,
  offline,
  timer,
}: {
  choices: QuickQuestion[];
  offline: boolean;
  timer: (prompt: string) => void;
}) {
  const [selected, select] = useState<string>();
  const answer = choices.find((item) => item.prompt === selected)?.answer;
  return (
    <View style={{ marginBottom: 6, gap: 6 }}>
      {answer && (
        <Text
          accessibilityLiveRegion="polite"
          style={[s.text, { textAlign: "center" }]}
        >
          {answer}
        </Text>
      )}
      <View style={[s.wrap, { justifyContent: "center", gap: 6 }]}>
        <Ionicons
          name={offline ? "cloud-offline-outline" : "flash-outline"}
          size={17}
          color={muted}
        />
        {choices.map(({ label, prompt, answer }) => {
          const expanded = !!answer && selected === prompt;
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={answer ? { expanded } : undefined}
              accessibilityHint={
                answer
                  ? "Show or hide the answer on this phone"
                  : "Add a timer on this phone"
              }
              onPress={() =>
                answer ? select(expanded ? undefined : prompt) : timer(prompt)
              }
              style={[c.shortcut, expanded && { backgroundColor: blue }]}
            >
              <Text style={[s.label, expanded && { color: color.surface }]}>
                {label}
              </Text>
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
  input: React.RefObject<React.ComponentRef<typeof NativeInput> | null>;
}) {
  const question = React.useSyncExternalStore(draft.subscribe, draft.get);
  const transcript = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [error, setError] = useState("");
  const capture = useCapture(
    draftMedia,
    (words) =>
      draft.commit([draft.get().trim(), words].filter(Boolean).join(" ")),
    setError,
  );
  const busy = capture.listening || capture.picking;
  const enabled = !busy && (!!question.trim() || !!capture.media.photo);
  const [focused, focus] = useState(false);
  return (
    <View style={{ marginHorizontal: 10, marginBottom: 5 }}>
      {!editing &&
        !busy &&
        !question &&
        !capture.media.photo &&
        !capture.media.audio?.length &&
        shortcuts.length > 0 && (
          <QuickActions
            choices={shortcuts}
            offline={offline}
            timer={(prompt) => send({}, prompt)}
          />
        )}
      {editing && (
        <View style={[s.row, { paddingHorizontal: space.sm, minHeight: 48 }]}>
          <Text style={[s.label, { flex: 1 }]} numberOfLines={1}>
            Editing {editing}
          </Text>
          <IconButton
            icon="close"
            accessibilityLabel="Cancel plan edit"
            onPress={cancelEdit}
          />
        </View>
      )}
      <Attachments
        media={capture.media}
        remove={busy ? undefined : capture.remove}
      />
      {error && <Text style={s.sub}>{error}</Text>}
      {capture.listening && (
        <ScrollView
          ref={transcript}
          style={{ flexGrow: 0, maxHeight: 3 * s.sub.lineHeight }}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            transcript.current?.scrollToEnd({ animated: false })
          }
        >
          <Text style={s.sub}>{capture.partial || "Listening…"}</Text>
        </ScrollView>
      )}
      <View style={[c.dock, focused && { borderColor: blue }]}>
        <IconButton
          icon="image-outline"
          accessibilityLabel="Attach photo"
          disabled={busy}
          onPress={capture.photo}
        />
        <IconButton
          icon={capture.listening ? "stop-circle" : "mic-outline"}
          tone={capture.listening ? "danger" : undefined}
          accessibilityLabel={
            capture.listening ? "Stop listening" : "Voice message"
          }
          accessibilityHint="Hold to choose English or Arabic"
          disabled={capture.picking}
          onPress={capture.voice}
          onLongPress={capture.listening ? undefined : capture.language}
        />
        <Input
          bare
          ref={input}
          multiline
          value={question}
          onChangeText={(text) => draft.commit(text)}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          accessibilityLabel="Ask Coach"
          placeholder={editing ? "What should change?" : "Message Coach…"}
          placeholderTextColor={muted}
          style={[
            s.text,
            {
              flex: 1,
              minHeight: 48,
              maxHeight: 112,
              paddingHorizontal: space.xs,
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
              s.icon,
              {
                backgroundColor: enabled ? blue : ice,
              },
            ]}
          >
            <Ionicons
              name="send"
              size={18}
              color={enabled ? color.surface : muted}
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
  const [draft, setDraft] = useState<{
    index: number;
    label: string;
    seconds: string;
  }>();
  const total = rows[rows.length - 1].end;
  return (
    <View style={{ gap: 2, marginVertical: space.xs }}>
      {rows.map(({ start, end, label, completed, left }, index) => {
        if (edit && draft?.index === index) {
          const seconds = Number(draft.seconds);
          const max = 3600 - total + end - start;
          const valid =
            draft.label.trim() &&
            /^\d+$/.test(draft.seconds) &&
            seconds >= 1 &&
            seconds <= max;
          return (
            <View
              key={start}
              style={{
                backgroundColor: ice,
                padding: space.sm,
                gap: 6,
                borderRadius: radius.small,
              }}
            >
              <Input
                accessibilityLabel="Interval instruction"

                maxLength={80}
                value={draft.label}
                onChangeText={(label) => setDraft({ ...draft, label })}
              />
              <View style={s.row}>
                <Input
                  accessibilityLabel="Interval seconds"
                  keyboardType="number-pad"
                  style={[{ flex: 1 }]}
                  value={draft.seconds}
                  onChangeText={(seconds) => setDraft({ ...draft, seconds })}
                />
                <Text style={s.sub}>sec</Text>
                <Button label="Cancel" onPress={() => setDraft(undefined)} />
                <Button
                  label="Save"
                  disabled={!valid}
                  onPress={() => {
                    edit(index, draft.label.trim(), seconds);
                    setDraft(undefined);
                  }}
                />
              </View>
              {!valid && (
                <Text style={s.sub}>
                  Enter an instruction and 1–{max} seconds.
                </Text>
              )}
            </View>
          );
        }
        const active = left !== undefined;
        const next = rows[index - 1]?.left !== undefined;
        const textColor = active ? color.surface : completed ? muted : ink;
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
              color={active ? color.surface : blue}
              size={13}
            />
            <Text style={[c.range, { color: active ? color.surface : muted }]}>
              {clock(start)}–{clock(end)}
            </Text>
            <Text
              style={[s.text, { flex: 1, color: textColor, fontWeight: "700" }]}
            >
              {active ? "Now: " : next ? "Next: " : ""}
              {label}
            </Text>
            {edit && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit interval ${index + 1}`}
                hitSlop={4}
                style={{ minHeight: 48, justifyContent: "center" }}
                onPress={() =>
                  setDraft({ index, label, seconds: String(end - start) })
                }
              >
                <Text
                  style={{
                    color: active ? color.surface : blue,
                    fontWeight: "700",
                  }}
                >
                  Edit
                </Text>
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
  reply,
  at,
  showTime,
  onToggleTime,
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
  at?: number;
  showTime?: boolean;
  onToggleTime?: () => void;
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
    <View style={s.group}>
      <Text selectable style={s.text}>
        <Text onPress={onToggleTime}>{reply}</Text>
        {showTime && <Text style={s.sub}> {formatMessageTime(at)}</Text>}
      </Text>
      <View style={[s.row, { gap: 6 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={
            (expanded ? "Collapse" : "Expand") + " workout, " + plan.title
          }
          onPress={() => toggle(!expanded)}
          style={[s.row, { minHeight: 48, flex: 1, gap: space.xs }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.item}>{plan.title}</Text>
            <Text style={s.meta}>
              {live ? "In progress · " : archived ? "Past workout · " : ""}
              {plan.date &&
                new Date(plan.date + "T12:00:00").toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                }) + " · "}
              {plan.steps.length}{" "}
              {plan.steps.length === 1 ? "exercise" : "exercises"}
              {sets > 0 && " · " + sets + (sets === 1 ? " set" : " sets")}
            </Text>
          </View>
          <Ionicons
            name={expanded ? "chevron-up" : "chevron-down"}
            color={blue}
            size={20}
          />
        </Pressable>
        {expanded && hasNotes && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: details }}
            accessibilityLabel={
              details ? "Hide coaching notes" : "Show coaching notes"
            }
            onPress={() => showDetails(!details)}
            style={{
              minHeight: 48,
              minWidth: 48,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={s.label}>{details ? "Hide notes" : "Notes"}</Text>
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
                    { flex: 1, minHeight: 48, justifyContent: "center" },
                    pressed && { backgroundColor: ice },
                  ]}
                >
                  <View style={s.row}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={[s.text, { fontWeight: "700" }]}>
                        {step.label}
                      </Text>
                      <Text style={s.label}>
                        {targetLabel(step)}
                        {step.id && loads?.[step.id] != null
                          ? " / " +
                            loads[step.id] +
                            " kg" +
                            (step.assisted ? " assist" : "")
                          : step.kind !== "timer" && step.kg != null
                            ? " · Suggested " +
                              step.kg +
                              " kg" +
                              (step.assisted ? " assist" : "")
                            : ""}
                      </Text>
                    </View>
                  </View>
                </Pressable>
                <ExerciseGuide {...step} compact />
              </View>
              {step.intervals && (
                <IntervalList rows={intervalRows(step.intervals)} />
              )}
              {details && !!step.details && (
                <Text style={[s.meta, { marginTop: space.xs }]}>
                  {step.details}
                </Text>
              )}
              {!historyOnly && step.kind === "timer" && !step.intervals && (
                <View style={{ alignSelf: "flex-start", marginTop: space.sm }}>
                  <Button
                    compact
                    label="Break down"
                    hint={"Break down " + step.label}
                    disabled={disabled || !canBreakDown}
                    onPress={() => edit(step.label)}
                  />
                </View>
              )}
            </View>
          ))}
        </View>
      )}
      {!historyOnly && (
        <View style={[s.row, { gap: space.xs }]}>
          {!live && (
            <Button
              fill
              compact
              tone="primary"
              label="Start workout"
              disabled={disabled}
              onPress={() => track()}
            />
          )}
          {!live && manual && (
            <Button
              fill
              compact
              label="Edit"
              hint="Edit manually"
              disabled={false}
              onPress={manual}
            />
          )}
          {(expanded || live) && (
            <Button
              fill
              compact
              label="Ask Coach to edit"
              disabled={disabled}
              onPress={() => edit()}
            />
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
    const intervals = w.intervals!.map((part, i) =>
      i === index ? { label, seconds } : part,
    );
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
    <Button
      compact
      fill={!idle}
      tone={focus ? "focus" : "primary"}
      disabled={disabled}
      label={running ? "Pause" : idle ? "Start" : "Resume"}
      onPress={() =>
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
  const readout = (
    <View style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}>
      <View style={{ marginRight: "auto" }}>
        {rows && (
          <Text
            style={[
              s.meta,
              focus && { color: color.liveMuted, fontWeight: "600" },
            ]}
          >
            Total left
          </Text>
        )}
        <Text style={[s.number, focus && { color: color.accent }]}>
          {timer
            ? clock(value)
            : open
              ? value + " reps"
              : value + " / " + w.target}
        </Text>
      </View>
      {current?.left !== undefined && (
        <View style={{ alignItems: "flex-end" }}>
          <Text
            style={[
              s.meta,
              focus && { color: color.liveMuted, fontWeight: "600" },
            ]}
          >
            Interval left
          </Text>
          <Text style={[s.number, { color: focus ? color.surface : blue }]}>
            {clock(current.left)}
          </Text>
        </View>
      )}
      {idle && !open && !rows && (
        <View style={[s.row, { gap: space.xs }]}>
          <Button
            compact
            tone={focus ? "live" : "soft"}
            label={timer ? "−15s" : "−"}
            hint={"Decrease " + unit + " target"}
            disabled={disabled || w.target === 1}
            onPress={() => change(-step)}
          />
          <Button
            compact
            tone={focus ? "live" : "soft"}
            label={timer ? "+15s" : "+"}
            hint={"Increase " + unit + " target"}
            disabled={disabled || w.target === 3600}
            onPress={() => change(step)}
          />
        </View>
      )}
      {idle && timerControl}
    </View>
  );
  const controls = (!timer || !idle) && (
    <View style={[s.row, { gap: space.xs }]}>
      {timer ? (
        <>
          {timerControl}
          {!done && (
            <>
              <Button
                fill
                compact
                tone={focus ? "live" : "soft"}
                label="−15s"
                disabled={disabled}
                onPress={() => {
                  const next = Math.max(1, value - 15);
                  update({
                    ...w,
                    until:
                      running && next ? nowMs() + next * 1000 : undefined,
                    value: next,
                  });
                }}
              />
              <Button
                fill
                compact
                tone={focus ? "live" : "soft"}
                label="+15s"
                disabled={disabled || (!!rows && value >= (w.target ?? 0))}
                onPress={() => {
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
            <Button
              fill
              compact
              tone={focus ? "live" : "soft"}
              label={done ? "Repeat" : "Restart"}
              disabled={disabled}
              onPress={() =>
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
          <Button
            fill
            compact
            tone={focus ? "focus" : "primary"}
            disabled={disabled || done || value >= 99999}
            label={w.kind === "sets" ? "Complete set" : "+1 rep"}
            onPress={() => {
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
            <Button
              fill
              compact
              tone={focus ? "live" : "soft"}
              label={done ? "Edit" : "Finish set"}
              disabled={disabled || !value}
              onPress={() => {
                if (!done) Vibration.vibrate([0, 35, 60, 55]);
                update({ ...w, finished: !done });
              }}
            />
          )}
          {!idle && (
            <Button
              fill
              compact
              tone={focus ? "live" : "soft"}
              label="Undo"
              disabled={disabled || !value || (open && done)}
              onPress={() =>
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
        <Button
          fill
          compact
          tone={focus ? "live" : "soft"}
          label="Reset"
          disabled={disabled || idle}
          onPress={() =>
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
  );
  const timerFirst = focus && timer;
  return (
    <View style={focus ? s.hero : s.group}>
      <View style={[s.row, !!actions && { flexWrap: "wrap" }]}>
        <Text
          style={[
            s.item,
            actions ? { flexBasis: 140, flexGrow: 1 } : { flex: 1 },
            focus && s.liveTitle,
          ]}
        >
          {w.label}
        </Text>
        {actions}
        <Text
          accessibilityLiveRegion="polite"
          style={[
            s.label,
            { fontSize: size.caption },
            focus && { color: color.accent },
          ]}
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
      {timerFirst && (
        <View style={s.liveTray}>
          {readout}
          {!open && !idle && (
            <Progress label={w.label} value={fraction} live={focus} />
          )}
          {controls}
        </View>
      )}
      {!!details && (
        <Text
          style={[
            s.meta,
            focus && { color: color.liveMuted, fontSize: size.caption },
          ]}
        >
          {details}
        </Text>
      )}
      {rows && (
        <IntervalList
          rows={rows}
          edit={focus && !disabled ? editInterval : undefined}
        />
      )}
      {guide && <FocusVisual id={guide} />}
      {!guide && <ExerciseGuide {...w} />}
      {!timerFirst && readout}
      {w.kind === "sets" && (
        <View style={s.wrap}>
          <Text style={focus ? s.white : s.sub}>Reps this set</Text>
          <Input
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
                borderRadius: radius.small,
                minHeight: 48,
              },
            ]}
          />
          <Text style={focus ? s.white : s.sub}>
            {(w.setReps ?? [])
              .map((n, i) => `${i + 1}: ${n ?? "?"}`)
              .join("  ")}
          </Text>
        </View>
      )}
      {open && !done && w.kind !== "sets" && (
        <View style={s.wrap}>
          <Text style={focus ? s.white : s.sub}>Enter reps</Text>
          <Input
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
                borderRadius: radius.small,
                minHeight: 48,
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
      {!timerFirst && !open && !idle && (
        <Progress label={w.label} value={fraction} live={focus} />
      )}
      {!timerFirst && controls}
    </View>
  );
}
const c = StyleSheet.create({
  interval: {
    backgroundColor: color.canvas,
    borderRadius: radius.small,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 7,
  },
  range: {
    fontSize: size.label,
    fontVariant: ["tabular-nums"],
    minWidth: 96,
  },
  step: {
    paddingVertical: 3,
    borderTopWidth: 1,
    borderColor: color.divider,
  },
  shortcut: {
    backgroundColor: ice,
    paddingHorizontal: space.md,
    minHeight: 48,
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  dock: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: color.surface,
    borderColor: color.divider,
    borderWidth: 1,
    borderRadius: radius.group,
    padding: 2,
    gap: 0,
  },
});
