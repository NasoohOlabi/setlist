import { TrainPage, type TrainScroll } from "./TrainPage";
import { randomUUID } from "expo-crypto";
import { PlanEditor } from "./PlanEditor";
import { identifyGuide } from "./guides.ts";
import { SelectionLibrary } from "./Guide";
import { LoadControl } from "./LoadControl";
import { markMotionEvent } from "./MotionTelemetry";
import { clock, subscribeClock } from "./pace.ts";
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, Text, View, Alert } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  IconButton,
  PageTitle,
  Group,
  Button,
  Pressable,
  Tooltip,
  useBackHandler,
  s,
  blue,
  muted,
  color,
  size,
  space,
  radius,
} from "./ui";
import { WidgetCard } from "./CoachChat";
import {
  type Plan,
  type Session,
  type Entry,
  activeLoad,
  advance,
  completeSet,
  sessionEvent,
  parseWeight,
  summary,
  describe,
  timerLeft,
  widgetValue,
} from "./training";

export function Workout({
  scroll,
  p,
  v,
  change,
  coach,
  finish,
  banner,
  recording = false,
}: {
  scroll: TrainScroll;
  p: Plan;
  v: Session;
  change: (v: Session, p?: Plan) => void;
  coach: () => void;
  finish: (entries: Entry[]) => void;
  banner?: React.ReactNode;
  recording?: boolean;
}) {
  const [editing, edit] = useState(false);
  const rail = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const chipX = useRef<Record<string, number>>({});
  const i = p.steps.findIndex((a) => a.id === v.current),
    x = p.steps[i];
  useEffect(() => {
    const pos = chipX.current[v.current];
    if (pos !== undefined)
      rail.current?.scrollTo({ x: Math.max(0, pos - space.page), animated: false });
  }, [v.current]);
  const sets = v.sets[v.current] ?? [];
  const load = activeLoad(x, v.loads);
  const confirmWeight = (kg: number | null) => {
    markMotionEvent("weight_edit", { ex: x.label, kg });
    change({ ...v, loads: { ...v.loads, [v.current]: kg } });
  };
  const parts = v.pace?.[v.current]?.parts;
  const [count, setCount] = useState(
    parts?.length
      ? ""
      : String(x.kind === "sets" ? (x.repsPerSet ?? 0) : (x.target ?? 0)),
  );
  const [weightText, setWeightText] = useState<string>();
  const invalidWeight =
    weightText !== undefined && Number.isNaN(parseWeight(weightText));
  const [, tick] = useState(0);
  const left = v.rest ? timerLeft(v.rest) : 0;
  const ticking = left > 0 || (!!v.timer?.until && widgetValue(v.timer) > 0);
  useEffect(() => {
    if (!ticking) return;
    return subscribeClock(() => tick((n) => n + 1));
  }, [ticking]);
  const entries = summary(p, v);
  const planned = x.kind === "sets" ? x.repsPerSet : x.target;
  const goal = planned
    ? `${planned} ${planned === 1 ? "rep" : "reps"}`
    : "To failure";
  const remainingSteps = p.steps.some((a) => !v.done.includes(a.id!));
  const inReview = v.review || v.done.includes(v.current);
  const resumeWorkout = () =>
    change({
      ...v,
      review: false,
      current: v.done.includes(v.current)
        ? p.steps.find((a) => !v.done.includes(a.id!))!.id!
        : v.current,
    });
  const confirmDiscard = () =>
    Alert.alert("Discard workout progress?", "The plan will remain in chat.", [
      { text: "Cancel" },
      { text: "Discard", onPress: () => finish([]) },
    ]);
  useBackHandler(() => {
    if (!inReview) return false;
    if (remainingSteps) resumeWorkout();
    else confirmDiscard();
    return true;
  });
  if (inReview)
    return (
      <TrainPage scroll={scroll}>
        <PageTitle
          left={
            remainingSteps ? (
              <IconButton
                icon="arrow-back"
                tone="soft"
                accessibilityLabel="Back to workout"
                onPress={resumeWorkout}
              />
            ) : undefined
          }
        >
          Review workout
        </PageTitle>
        <Group title={p.title}>
          <Text style={s.meta}>
            Only completed sets and timed exercises will be saved.
          </Text>
          {entries.length ? (
            entries.map((a, j) => (
              <View
                key={j}
                style={[
                  j > 0 && {
                    borderTopWidth: 1,
                    borderTopColor: color.divider,
                    paddingTop: space.sm,
                  },
                ]}
              >
                <Text style={s.text}>{describe(a)}</Text>
              </View>
            ))
          ) : (
            <Text style={s.sub}>No completed sets yet.</Text>
          )}
        </Group>
        <Button
          tone="primary"
          label="Save to log"
          disabled={!entries.length}
          onPress={() => finish(entries)}
        />
        <View style={s.row}>
          {remainingSteps && (
            <Button
              fill
              label="Continue workout"
              onPress={resumeWorkout}
            />
          )}
          <Button
            fill
            tone="danger"
            label="Discard session"
            onPress={confirmDiscard}
          />
        </View>
      </TrainPage>
    );
  const n = Number(count);
  const machine =
    !left && x.kind !== "timer"
      ? identifyGuide(x.label, !!x.assisted, x.guideId)
      : undefined;
  const complete = () => {
    const started = v.pace?.[v.current]?.started;
    markMotionEvent("complete_set", {
      ex: x.label,
      set: sets.length + 1,
      target: x.target ?? 1,
      kg: load ?? null,
      reps: n,
      started: started ?? null,
      restSeconds: x.restSeconds ?? 60,
    });
    change(completeSet(p, v, n));
  };
  const other =
    (machine === "legCurl" || machine === "extension") &&
    !v.pace?.[v.current]?.started &&
    !parts?.length
      ? p.steps.find(
          (step) =>
            step.kind !== "timer" &&
            !v.done.includes(step.id!) &&
            identifyGuide(step.label, !!step.assisted, step.guideId) ===
              (machine === "extension" ? "legCurl" : "extension"),
        )
      : undefined;
  const disabled = !n || invalidWeight || (!!parts?.length && load == null);

  const skipLabel = sets.length ? "Skip remaining sets" : "Skip exercise";
  function confirmSkip() {
    const next = advance(p, v, sets.length > 0);
    const destination = next.review
      ? "Continue to workout review?"
      : "Continue to " +
        p.steps.find((step) => step.id === next.current)?.label +
        "?";
    Alert.alert(
      skipLabel,
      (sets.length ? "Your logged sets will stay in this workout. " : "") +
        destination,
      [
        { text: "Cancel", style: "cancel" },
        { text: skipLabel, onPress: () => change(next) },
      ],
    );
  }
  const canSwap =
    x.kind === "sets" &&
    !v.pace?.[v.current]?.started &&
    !parts?.length &&
    (x.target ?? 0) > sets.length;
  const swapControl = canSwap ? (
    <SelectionLibrary
      compact
      swap={{
        label: x.label,
        remaining: sets.length > 0,
        splitSets:
          (x.target ?? 0) - sets.length >= 2
            ? (x.target ?? 0) - sets.length
            : undefined,
        onPick: (label, second) => {
          const remaining = x.target! - sets.length;
          const replacement = (name: string, target: number, id: string) => ({
            ...x,
            id,
            label: name,
            target,
            kg: undefined,
            guideId: undefined,
            assisted: name.includes("M987"),
            details: "",
          });
          const first = replacement(
            label,
            second ? Math.ceil(remaining / 2) : remaining,
            sets.length ? randomUUID() : v.current,
          );
          const steps = [...p.steps];
          steps.splice(
            i,
            1,
            ...(sets.length ? [{ ...x, target: sets.length }] : []),
            first,
            ...(second
              ? [
                  replacement(
                    second,
                    Math.floor(remaining / 2),
                    randomUUID(),
                  ),
                ]
              : []),
          );
          const loads = { ...v.loads };
          const pace = { ...v.pace };
          if (!sets.length) {
            delete loads[v.current];
            delete pace[v.current];
          }
          setWeightText(undefined);
          setCount(String(x.repsPerSet ?? 0));
          change(
            {
              ...v,
              loads,
              pace,
              current: first.id,
              done: sets.length ? [...v.done, v.current] : v.done,
            },
            { ...p, steps },
          );
        },
      }}
    />
  ) : null;
  const actions = (
    <View style={[s.row, { gap: space.xs }]}>
      {swapControl}
      {(
        [
          ["Ask Coach", "chatbubbles-outline", coach],
          [skipLabel, "play-skip-forward", confirmSkip],
        ] as const
      ).map(([label, icon, onPress]) => (
        <Tooltip key={label} title={label}>
          <IconButton
            icon={icon}
            tone="live"
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={onPress}
          />
        </Tooltip>
      ))}
    </View>
  );
  const content = (
    <View style={[s.stack, { gap: space.sm }]}>
      {editing && (
        <PlanEditor
          plan={p}
          session={v}
          close={() => edit(false)}
          save={(plan) => {
            const current = plan.steps.find((a) => a.id === v.current);
            const next =
              current ?? plan.steps.find((a) => !v.done.includes(a.id!));
            const session = current
              ? v
              : {
                  ...sessionEvent(v, { type: "leave" }),
                  current: next?.id ?? plan.steps[0].id!,
                  review: !next,
                };
            const loads = { ...session.loads };
            for (const step of plan.steps) {
              const old = p.steps.find((b) => b.id === step.id);
              if (
                old &&
                (old.label !== step.label ||
                  old.assisted !== step.assisted ||
                  old.kg !== step.kg)
              )
                delete loads[step.id!];
            }
            if (current) {
              if (
                current.repsPerSet !== x.repsPerSet ||
                current.kind !== x.kind
              )
                setCount(String(current.repsPerSet ?? ""));
              if (current.label !== x.label || activeLoad(current, loads) !== load)
                setWeightText(undefined);
            }
            change({ ...session, loads }, plan);
            edit(false);
          }}
        />
      )}
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" numberOfLines={1} style={s.h}>
            {p.title}
          </Text>
          <View style={[s.row, { gap: space.xs }]}>
            <Text style={[s.label, { fontSize: size.caption }]}>
              Exercise {i + 1} of {p.steps.length}
              {recording ? " · REC" : ""}
            </Text>
            {other && (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  change({
                    ...sessionEvent(v, { type: "leave" }),
                    current: other.id!,
                  })
                }
                style={{
                  minHeight: 32,
                  minWidth: 48,
                  paddingHorizontal: space.sm,
                  backgroundColor: color.live,
                  borderRadius: radius.pill,
                }}
              >
                <Text
                  style={{
                    color: color.surface,
                    fontSize: size.micro,
                    fontWeight: "700",
                  }}
                >
                  {"\u21c4 "}
                  {machine === "extension" ? "M990 Curl" : "M991 Extension"}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
        <Button compact label="Edit workout" onPress={() => edit(true)} />
      </View>
      {banner}
      {p.steps.length > 1 && (
        <ScrollView
          ref={rail}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space.xs }}
        >
          {p.steps.map((a, j) => {
            const done = v.done.includes(a.id!);
            const skipped = v.skipped?.includes(a.id!);
            const current = i === j;
            const short = a.label.replace(/\s+\([MP]\d{3}\)$/, "");
            return (
              <Pressable
                key={a.id}
                onLayout={(e) => {
                  chipX.current[a.id!] = e.nativeEvent.layout.x;
                  if (current)
                    rail.current?.scrollTo({
                      x: Math.max(0, e.nativeEvent.layout.x - space.page),
                      animated: false,
                    });
                }}
                accessibilityLabel={"Switch to " + a.label}
                accessibilityState={{ selected: current }}
                disabled={!!v.timer || done || current}
                onPress={() =>
                  change({
                    ...sessionEvent(v, { type: "leave" }),
                    current: a.id!,
                  })
                }
                style={[
                  s.row,
                  {
                    minHeight: 40,
                    paddingHorizontal: space.sm,
                    borderRadius: radius.pill,
                    gap: space.xs,
                    backgroundColor: current
                      ? blue
                      : skipped
                        ? color.control
                        : done
                          ? color.successTint
                          : color.surface,
                    borderWidth: 1,
                    borderColor: current
                      ? blue
                      : done
                        ? color.success
                        : color.cardBorder,
                  },
                ]}
              >
                {skipped ? (
                  <Ionicons
                    accessible={false}
                    name="play-skip-forward"
                    size={13}
                    color={muted}
                  />
                ) : done ? (
                  <Ionicons
                    accessible={false}
                    name="checkmark"
                    size={14}
                    color={color.success}
                  />
                ) : (
                  <Text
                    style={{
                      fontSize: size.micro,
                      fontWeight: "700",
                      color: current ? color.surface : blue,
                    }}
                  >
                    {j + 1}
                  </Text>
                )}
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: size.caption,
                    fontWeight: current ? "700" : "600",
                    maxWidth: 120,
                    color: current
                      ? color.surface
                      : skipped
                        ? muted
                        : done
                          ? color.success
                          : color.ink,
                  }}
                >
                  {short}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {x.kind === "timer" ? (
        <>
          <WidgetCard
            actions={actions}
            key={v.current}
            focus
            disabled={false}
            widget={v.timer ?? x}
            update={(timer) => {
              const plan =
                timer.intervals && timer.intervals !== x.intervals
                  ? {
                      ...p,
                      steps: p.steps.map((step) =>
                        step === x
                          ? {
                              ...step,
                              intervals: timer.intervals,
                              target: timer.target,
                            }
                          : step,
                      ),
                    }
                  : p;
              change({ ...v, timer }, plan);
            }}
          />
          <Button
            label="Complete exercise"
            tone="focus"
            disabled={!v.timer || widgetValue(v.timer) > 0}
            onPress={() =>
              change(advance(p, v), {
                ...p,
                steps: p.steps.map((a) =>
                  a === x ? { ...a, target: v.timer!.target } : a,
                ),
              })
            }
          />
        </>
      ) : (
        <LoadControl
          live={{
            actions,
            workout: true,
            label: x.label,
            guideId: x.guideId,
            goal,
            completedSets: sets,
            rest:
              left > 0 ? (
                <>
                  <View style={[s.row, { justifyContent: "space-between" }]}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          color: color.accent,
                          fontSize: size.micro,
                          fontWeight: "700",
                        }}
                      >
                        Rest
                      </Text>
                      <Text style={s.white}>
                        Set {sets.length + 1} of {x.target} · {goal}
                      </Text>
                    </View>
                    <Text style={s.big}>{clock(left)}</Text>
                  </View>
                  <View style={s.row}>
                    <Button
                      fill
                      tone="live"
                      label="+15s"
                      onPress={() => {
                        markMotionEvent("rest_extend", { ex: x.label, ms: 15000 });
                        change(sessionEvent(v, { type: "extend", ms: 15000 }));
                      }}
                    />
                    <Button
                      fill
                      tone="focus"
                      label="Skip rest"
                      onPress={() => {
                        markMotionEvent("rest_skip", { ex: x.label });
                        change(sessionEvent(v, { type: "skip" }));
                      }}
                    />
                  </View>
                </>
              ) : undefined,
            index: sets.length + 1,
            total: x.kind === "sets" ? x.target! : 1,
            reps: count,
            setReps: (next) => {
              markMotionEvent("reps_edit", { ex: x.label, reps: next });
              setCount(next);
            },
            pace: v.pace?.[v.current],
            dispatch: (event) => {
              if (event.type === "start")
                markMotionEvent("start_set", {
                  ex: x.label,
                  set: sets.length + 1,
                  target: x.target ?? 1,
                  kg: load ?? null,
                  source: "workout",
                });
              change(sessionEvent(v, event));
            },
            complete,
            disabled,
            details: x.details,
          }}
          value={weightText ?? String(load ?? "")}
          assisted={x.assisted}
          resting={left > 0}
          parts={parts}
          set={(text) => {
            setWeightText(text);
            const kg = parseWeight(text);
            if (!Number.isNaN(kg)) confirmWeight(kg);
          }}
          split={(part, next) => {
            markMotionEvent("drop_set", {
              ex: x.label,
              set: sets.length + 1,
              partKg: part.kg,
              partReps: part.reps,
              nextKg: next,
            });
            setWeightText(undefined);
            setCount("");
            change({
              ...sessionEvent(v, { type: "split", part }),
              loads: { ...v.loads, [v.current]: next },
            });
          }}
          undo={(previous) => {
            setWeightText(undefined);
            setCount(String(previous.reps));
            change({
              ...sessionEvent(v, { type: "undoSplit" }),
              loads: { ...v.loads, [v.current]: previous.kg },
            });
          }}
        />
      )}
      <Group
        rows
        title="This workout"
        right={
          <Button
            compact
            tone="plain"
            label="Review & finish"
            onPress={() => change({ ...v, review: true })}
          />
        }
      >
        {p.steps.map((a, j) => {
          const done = v.done.includes(a.id!);
          const status = v.skipped?.includes(a.id!)
            ? "Skipped"
            : done
              ? "Done"
              : i === j
                ? "Current"
                : v.timer
                  ? "Pending"
                  : undefined;
          const logged = v.sets[a.id!]?.length ?? 0;
          return (
            <Pressable
              key={a.id}
              accessibilityLabel={"Go to " + a.label}
              accessibilityState={{ selected: i === j }}
              accessibilityValue={status ? { text: status } : undefined}
              accessibilityRole="button"
              disabled={!!v.timer || done || i === j}
              onPress={() =>
                change({
                  ...sessionEvent(v, { type: "leave" }),
                  current: a.id!,
                })
              }
              style={[
                s.row,
                {
                  paddingHorizontal: space.sm,
                  paddingVertical: space.xs,
                  borderRadius: radius.small,
                  backgroundColor: i === j ? color.tint : color.surface,
                },
              ]}
            >
              <Text style={{ color: blue, fontWeight: "700", width: 20 }}>
                {j + 1}
              </Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.text, { fontSize: size.secondary }]}>
                  {a.label}
                </Text>
                {logged > 0 && a.kind === "sets" && (
                  <Text style={s.meta}>
                    {logged}/{a.target} sets logged
                  </Text>
                )}
              </View>
              <Ionicons
                accessible={false}
                name={
                  status === "Skipped"
                    ? "play-skip-forward-outline"
                    : status === "Pending"
                      ? "time-outline"
                      : done
                        ? "checkmark"
                        : i === j
                          ? "play"
                          : "chevron-forward"
                }
                color={
                  status === "Skipped"
                    ? muted
                    : done
                      ? color.success
                      : i === j
                        ? blue
                        : muted
                }
                size={20}
              />
            </Pressable>
          );
        })}
      </Group>
    </View>
  );
  return (
    <TrainPage
      scroll={scroll}
      start={
        x.kind !== "timer" && !left && v.pace?.[v.current]?.started == null
          ? () => {
              markMotionEvent("start_set", {
                ex: x.label,
                set: sets.length + 1,
                target: x.target ?? 1,
                kg: load ?? null,
                source: "workout",
              });
              change(sessionEvent(v, { type: "start" }));
            }
          : undefined
      }
    >
      {content}
    </TrainPage>
  );
}
