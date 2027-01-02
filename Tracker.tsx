import { identifyGuide } from "./guides.ts";
import { ExerciseGuide, SelectionLibrary } from "./Guide";
import { LoadControl } from "./LoadControl";
import { TrainPage, type TrainScroll } from "./TrainPage";
import { durableState } from "./runtime.ts";

import {
  clock,
  finishLoad,
  nowMs,
  recordEvent,
  subscribeClock,
  type Pace,
} from "./pace.ts";
import { syncAlert } from "./alerts";
import { syncTrackerTimer } from "./FloatingTimer";
import { markMotionEvent, syncTrackerMotion } from "./MotionTelemetry";
import React, { useEffect, useState } from "react";
import { View, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  PageTitle,
  Group,
  Button,
  Field,
  IconButton,
  Pressable,
  useBackHandler,
  s,
  blue,
  color,
  size,
  space,
  radius,
} from "./ui";
import { read, write } from "./store";
import {
  parseWeight,
  weightSummary,
  timerLeft,
  today,
  type Entry,
  type Plan,
} from "./training";

const empty = {
  sets: [] as number[],
  weights: [] as (number | null)[],
  until: 0,
  date: "",
  exercise: "Pull-ups",
  kg: "",
  pace: undefined as Pace | undefined,
  assisted: true,
  rest: "60",
  reps: "5",
  nextReps: undefined as string | undefined,
  target: "5",
};
export function clearTracker() {
  const current = read("active", empty);
  write("active", {
    ...current,
    kg: "",
    sets: [],
    weights: [],
    pace: undefined,
    nextReps: undefined,
    until: 0,
    date: "",
  });
  if (current.until) syncAlert("train-rest", current.exercise);
  syncTrackerTimer({ until: 0, sets: [] });
}
export function Tracker({
  scroll,
  build,
  proposal,
  preview,
  startProposal,
  edit,
  banner,
}: {
  scroll: TrainScroll;
  build: () => void;
  proposal?: string | Plan;
  preview: () => void;
  startProposal?: () => void;
  edit: (v: Entry, active?: boolean) => void;
  banner?: React.ReactNode;
}) {
  const [tracker] = useState(() =>
    durableState(
      () => {
        const saved = read("active", empty);
        // Older sessions stored only one weight for all completed sets.
        return {
          ...saved,
          kg:
            !saved.weights && !saved.sets.length && saved.kg === "25"
              ? ""
              : saved.kg,
          weights: saved.weights ?? saved.sets.map(() => parseWeight(saved.kg)),
        };
      },
      (value) => write("active", value),
    ),
  );
  const a = React.useSyncExternalStore(tracker.subscribe, tracker.get);
  const [now, tick] = useState(nowMs);
  const [config, configure] = useState(false);
  const remaining = timerLeft(a.until, now);
  useEffect(() => {
    if (!remaining) return;
    return subscribeClock(() => tick(nowMs()));
  }, [a.until, !!remaining]);
  function update(patch: Partial<typeof a>) {
    const next = { ...tracker.get(), ...patch };
    tracker.commit(next);
    syncTrackerTimer(next);
    syncTrackerMotion(next);
    if (a.until !== next.until)
      syncAlert("train-rest", "Rest over \u2014 " + next.exercise, next.until);
    tick(nowMs());
  }
  const count = a.sets.length;
  const [opened, open] = useState(false);
  const tracking =
    opened || !!count || !!a.pace?.started || !!a.pace?.parts?.length;
  const canLeaveQuickSet =
    tracking && !config && !count && !a.pace?.started && !a.pace?.parts?.length;
  useBackHandler(() => {
    if (config) {
      configure(false);
      return true;
    }
    if (canLeaveQuickSet) {
      open(false);
      return true;
    }
    return false;
  });
  const valid = (n: string) => Number.isInteger(+n) && +n > 0;
  const kg = parseWeight(a.kg);
  const ready =
    valid(a.target) &&
    +a.target <= 30 &&
    valid(a.rest) &&
    a.exercise.trim() &&
    !Number.isNaN(kg);
  const complete = count >= +a.target;

  const disabled =
    !ready || !+a.reps || (!!a.pace?.parts?.length && kg == null);
  function logSet() {
    const set = finishLoad(a.pace?.parts, +a.reps, kg);
    markMotionEvent("complete_set", {
      ex: a.exercise,
      set: count + 1,
      target: +a.target,
      kg: set.kg ?? null,
      reps: set.reps,
      source: "quick_set",
    });
    const pace = recordEvent(a.pace, count, {
      type: "finish",
      kg: set.kg,
      parts: set.parts,
      restSeconds: count + 1 < +a.target ? +a.rest : 0,
    });
    update({
      date: a.date || today(),
      sets: [...a.sets, set.reps],
      reps: a.nextReps ?? a.reps,
      nextReps: undefined,
      weights: [...a.weights, set.kg ?? null],
      pace,
      until: pace.history.at(-1)?.restUntil ?? 0,
    });
  }
  function review() {
    const weights = weightSummary(
      a.sets.map((reps, i) => ({
        reps,
        kg: a.weights[i],
        parts: a.pace?.history[i]?.parts,
      })),
    );
    edit(
      {
        kind: "strength",
        date: a.date,
        exercise: a.exercise,
        sets: a.sets,
        kg: weights.kg,
        efforts: a.pace?.history,
        assisted: a.assisted,
        notes: [weights.notes, "Rest target " + a.rest + " s"]
          .filter(Boolean)
          .join("\n"),
      },
      true,
    );
  }
  const planObj = typeof proposal === "object" ? proposal : undefined;
  const proposalTitle = planObj?.title ?? (typeof proposal === "string" ? proposal : undefined);
  const proposalSets = planObj?.steps.reduce(
    (sum, step) => sum + (step.kind === "sets" ? (step.target ?? 0) : 0),
    0,
  );
  const quickSets = a.sets.map((reps, i) => ({
    reps,
    kg: a.weights[i],
    parts: a.pace?.history[i]?.parts,
  }));
  const logActions = [
    {
      label: "Treadmill",
      short: "Treadmill",
      icon: "walk-outline" as const,
      onPress: () =>
        edit({
          kind: "treadmill",
          date: today(),
          minutes: 0,
          speed: null,
          incline: null,
          peak: null,
          moderate: null,
          vigorous: null,
          notes: "",
        }),
    },
    {
      label: "Strength exercise",
      short: "Strength",
      icon: "barbell-outline" as const,
      onPress: () =>
        edit({
          kind: "strength",
          date: today(),
          exercise: "",
          sets: [],
          kg: null,
          assisted: false,
          notes: "",
        }),
    },
    {
      label: "Training note",
      short: "Note",
      icon: "document-text-outline" as const,
      onPress: () => edit({ kind: "note", date: today(), notes: "" }),
    },
  ];
  const content = (
    <View style={s.stack}>
      {!config && !tracking && (
        <>
          <PageTitle>Train</PageTitle>
          {banner}
          {proposalTitle && (
            <View style={s.hero}>
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <Text
                  style={{
                    color: color.accent,
                    fontSize: size.micro,
                    fontWeight: "700",
                  }}
                >
                  Proposed workout
                </Text>
                {planObj && (
                  <Text
                    style={{
                      color: color.liveMuted,
                      fontSize: size.micro,
                      fontWeight: "600",
                    }}
                  >
                    {planObj.steps.length} exercises
                    {proposalSets ? " · " + proposalSets + " sets" : ""}
                  </Text>
                )}
              </View>
              <Text style={s.liveTitle}>{proposalTitle}</Text>
              {planObj && planObj.steps.length > 0 && (
                <Text
                  numberOfLines={1}
                  style={{ color: color.liveMuted, fontSize: size.caption }}
                >
                  {planObj.steps
                    .map((step) => step.label.replace(/\s+\([MP]\d{3}\)$/, ""))
                    .join(" · ")}
                </Text>
              )}
              <View style={s.row}>
                {startProposal && (
                  <Button
                    fill
                    icon="play"
                    label="Start workout"
                    tone="focus"
                    onPress={startProposal}
                  />
                )}
                <Button
                  fill
                  label="Review & edit"
                  tone={startProposal ? "live" : "focus"}
                  onPress={preview}
                />
              </View>
            </View>
          )}
          <View style={s.row}>
            <Button
              fill
              icon="add"
              label="Build a workout"
              tone={proposalTitle ? "soft" : "primary"}
              onPress={build}
            />
            <SelectionLibrary tile />
          </View>
        </>
      )}
      <View style={tracking && !config ? s.stack : s.group}>
        <View style={s.toolbar}>
          <View style={[s.row, { flex: 1 }]}>
            {config && (
              <IconButton
                icon="arrow-back"
                tone="soft"
                accessibilityLabel="Back"
                onPress={() => configure(false)}
              />
            )}
            {canLeaveQuickSet && (
              <Button
                iconOnly
                tone="soft"
                icon="arrow-back"
                label="Back to Train"
                onPress={() => open(false)}
              />
            )}
            <Text accessibilityRole="header" style={s.h}>
              {config
                ? "Edit exercise"
                : count || a.pace?.started
                  ? "Quick set in progress"
                  : "Quick set"}
            </Text>
          </View>
          <Button
            compact
            tone="plain"
            label={config ? "Close" : "Setup"}
            onPress={() => configure(!config)}
          />
        </View>
        {config ? (
          <View style={s.stack}>
            <Field
              label="Exercise"
              value={a.exercise}
              set={(exercise) => {
                const guide = identifyGuide(exercise, a.assisted);
                update({
                  exercise,
                  ...(!count && guide ? { assisted: guide === "pullup" } : {}),
                });
              }}
            />
            {!count && !a.pace?.started && !a.pace?.parts?.length && (
              <SelectionLibrary
                swap={{
                  label: a.exercise,
                  onPick: (exercise) =>
                    update({
                      exercise,
                      assisted: false,
                      kg: "",
                      pace: undefined,
                    }),
                }}
              />
            )}
            <Field
              label="Weight (kg), blank if unknown"
              value={a.kg}
              numeric
              set={(kg) => update({ kg })}
            />
            <Button
              label={
                a.assisted
                  ? "Assistance ✓  ·  Switch to load"
                  : "Load ✓  ·  Switch to assistance"
              }
              onPress={() => update({ assisted: !a.assisted })}
            />
            <View style={s.row}>
              <Field
                label="Sets (1–30)"
                numeric
                value={a.target}
                set={(target) => update({ target })}
              />
              <Field
                label="Rest (sec)"
                numeric
                value={a.rest}
                set={(rest) => update({ rest })}
              />
            </View>
            <Button
              tone="primary"
              label="Done"
              disabled={!ready}
              onPress={() => {
                configure(false);
                open(true);
              }}
            />
          </View>
        ) : (
          <>
            {!tracking ? (
              <Button
                icon="play-circle"
                row
                label={
                  "Open " +
                  (a.assisted && a.exercise === "Pull-ups"
                    ? "assisted pull-ups"
                    : a.exercise)
                }
                subtitle={
                  a.target +
                  " sets · " +
                  a.reps +
                  " reps · " +
                  a.rest +
                  "s rest" +
                  (a.kg ? " · " + a.kg + " kg" : "")
                }
                disabled={!ready}
                onPress={() => open(true)}
              />
            ) : (
              <>
                {!complete && (
                  <LoadControl
                    live={{
                      label: a.exercise,
                      completedSets: quickSets,
                      rest:
                        remaining > 0 ? (
                          <>
                            <View
                              style={[s.row, { justifyContent: "space-between" }]}
                            >
                              <Text style={s.white}>
                                Rest before set {count + 1}
                              </Text>
                              <Text style={s.big}>{clock(remaining)}</Text>
                            </View>
                            <View style={s.row}>
                              <Button
                                fill
                                tone="live"
                                label="+15s"
                                onPress={() =>
                                  update({
                                    until: Math.max(a.until, nowMs()) + 15000,
                                  })
                                }
                              />
                              <Button
                                fill
                                tone="focus"
                                label="End rest"
                                onPress={() =>
                                  update({
                                    until: 0,
                                    pace: recordEvent(a.pace, count, {
                                      type: "skip",
                                    }),
                                  })
                                }
                              />
                            </View>
                          </>
                        ) : undefined,
                      index: count + 1,
                      total: +a.target,
                      reps: a.reps,
                      setReps: (reps) => update({ reps }),
                      pace: a.pace,
                      dispatch: (event) =>
                        update({
                          pace: recordEvent(a.pace, count, event),
                          until: 0,
                        }),
                      complete: logSet,
                      disabled,
                    }}
                    value={a.kg}
                    set={(kg) => update({ kg })}
                    assisted={a.assisted}
                    resting={remaining > 0}
                    parts={a.pace?.parts}
                    split={(part, next) =>
                      update({
                        kg: String(next),
                        pace: recordEvent(a.pace, count, {
                          type: "split",
                          part,
                        }),
                        nextReps: a.nextReps ?? a.reps,
                        reps: "0",
                      })
                    }
                    undo={(prev) =>
                      update({
                        kg: String(prev.kg),
                        pace: recordEvent(a.pace, count, { type: "undoSplit" }),
                        reps: String(prev.reps),
                      })
                    }
                  />
                )}
                {complete && !!count && (
                  <View style={s.hero}>
                    <View style={[s.row, { justifyContent: "space-between" }]}>
                      <View>
                        <Text style={s.white}>{a.exercise}</Text>
                        <Text style={{ color: color.liveMuted, fontSize: size.caption }}>
                          {count} sets completed
                        </Text>
                      </View>
                      <Text style={s.big}>
                        {a.sets.reduce((x, y) => x + y, 0)} reps
                      </Text>
                    </View>
                    <Button label="Review sets" tone="focus" onPress={review} />
                  </View>
                )}
                <ExerciseGuide
                  label={a.exercise}
                  assisted={a.assisted}
                  browse
                />
                {!!count && (
                  <View style={[s.stack, { gap: space.xs }]}>
                    <Text style={s.meta}>
                      {a.date} · Unsaved sets kept on device
                    </Text>
                    <View style={s.row}>
                      <Button
                        fill
                        label="Undo set"
                        disabled={!!a.pace?.parts?.length}
                        onPress={() =>
                          update({
                            sets: a.sets.slice(0, -1),
                            weights: a.weights.slice(0, -1),
                            pace: recordEvent(a.pace, count, { type: "undo" }),
                            until: 0,
                            date: count === 1 ? "" : a.date,
                          })
                        }
                      />
                      {!complete && (
                        <Button
                          fill
                          tone="primary"
                          label="Finish early"
                          onPress={review}
                        />
                      )}
                    </View>
                  </View>
                )}
              </>
            )}
            {!ready && (
              <Text style={s.sub}>
                Check exercise, weight, sets and rest in Setup.
              </Text>
            )}
          </>
        )}
      </View>
      {!config && !tracking && (
        <Group title="Log past activity">
          <View style={s.row}>
            {logActions.map(({ label, short, icon, onPress }) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={onPress}
                style={{
                  flex: 1,
                  alignItems: "center",
                  gap: space.xs,
                  paddingVertical: space.sm,
                  paddingHorizontal: space.xs,
                  borderRadius: radius.medium,
                  backgroundColor: color.surfaceMuted,
                }}
              >
                <Ionicons accessible={false} name={icon} size={22} color={blue} />
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: size.caption,
                    fontWeight: "600",
                    color: color.ink,
                  }}
                >
                  {short}
                </Text>
              </Pressable>
            ))}
          </View>
        </Group>
      )}
    </View>
  );
  return (
    <TrainPage
      scroll={scroll}
      start={
        tracking && !config && !complete && !remaining && a.pace?.started == null
          ? () => {
              markMotionEvent("start_set", {
                ex: a.exercise,
                set: count + 1,
                target: +a.target,
                kg: kg ?? null,
                source: "quick_set",
              });
              update({ pace: recordEvent(a.pace, count, { type: "start" }) });
            }
          : undefined
      }
    >
      {content}
    </TrainPage>
  );
}
