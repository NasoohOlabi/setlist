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
import React, { useEffect, useState } from "react";
import { View, Text } from "react-native";
import { PageTitle, Group, Button, Field, s, color } from "./ui";
import { read, write } from "./store";
import {
  parseWeight,
  weightSummary,
  timerLeft,
  today,
  type Entry,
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
  syncTrackerTimer({ ...current, until: 0 });
}
export function Tracker({
  scroll,
  build,
  proposal,
  preview,
  edit,
}: {
  scroll: TrainScroll;
  build: () => void;
  proposal?: string;
  preview: () => void;
  edit: (v: Entry, active?: boolean) => void;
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
    if (a.until !== next.until)
      syncAlert("train-rest", "Rest over \u2014 " + next.exercise, next.until);
    tick(nowMs());
  }
  const count = a.sets.length;
  const [opened, open] = useState(false);
  const tracking =
    opened || !!count || !!a.pace?.started || !!a.pace?.parts?.length;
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
  const content = (
    <View style={s.stack}>
      {!config && !tracking && (
        <>
          <PageTitle>Train</PageTitle>
          <Group>
            {proposal && (
              <View style={s.hero}>
                <Text style={s.white}>Proposed workout</Text>
                <Text style={[s.h, { color: color.surface }]}>{proposal}</Text>
                <Button label="Review & edit" tone="focus" onPress={preview} />
              </View>
            )}
            {!proposal && (
              <Text accessibilityRole="header" style={s.h}>
                Your workout
              </Text>
            )}
            <Button
              icon="add"
              label="Build a workout"
              tone={proposal ? "soft" : "primary"}
              onPress={build}
            />
            <SelectionLibrary />
          </Group>
        </>
      )}
      <View style={tracking && !config ? s.stack : s.group}>
        <View style={s.toolbar}>
          <Text accessibilityRole="header" style={s.h}>
            {config
              ? "Edit exercise"
              : count || a.pace?.started
                ? "Quick set in progress"
                : "Quick set"}
          </Text>
          <Button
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
                icon="play-outline"
                row
                label={
                  "Open " +
                  (a.assisted && a.exercise === "Pull-ups"
                    ? "assisted pull-ups"
                    : a.exercise)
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
                      rest:
                        remaining > 0 ? (
                          <>
                            <Text style={s.white}>
                              Rest before set {count + 1}
                            </Text>
                            <Text style={s.big}>{clock(remaining)}</Text>
                            <Button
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
                    <Text style={s.white}>{a.exercise}</Text>
                    <Text style={s.big}>
                      {a.sets.reduce((x, y) => x + y, 0)} reps
                    </Text>
                    <Button label="Review sets" tone="focus" onPress={review} />
                  </View>
                )}
                <ExerciseGuide
                  label={a.exercise}
                  assisted={a.assisted}
                  browse
                />
                {!!count && (
                  <Text style={s.sub}>
                    Completed sets / {a.sets.join("  \u00b7  ")} reps
                  </Text>
                )}
                {!!count && (
                  <>
                    <Text style={s.sub}>
                      {a.date} · Unsaved sets kept on device
                    </Text>
                    <View style={s.row}>
                      <Button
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
                        <Button label="Finish early" onPress={review} />
                      )}
                    </View>
                  </>
                )}
                {!count && !a.pace?.started && !a.pace?.parts?.length && (
                  <Button label="Back to Train" onPress={() => open(false)} />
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
      {!config && (
        <Group rows title="Log past activity">
          <Button
            row
            icon="walk-outline"
            label="Treadmill"
            onPress={() =>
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
              })
            }
          />
          <Button
            row
            icon="barbell-outline"
            label="Strength exercise"
            onPress={() =>
              edit({
                kind: "strength",
                date: today(),
                exercise: "",
                sets: [],
                kg: null,
                assisted: false,
                notes: "",
              })
            }
          />
          <Button
            row
            icon="document-text-outline"
            label="Training note"
            onPress={() => edit({ kind: "note", date: today(), notes: "" })}
          />
        </Group>
      )}
    </View>
  );
  return (
    <TrainPage
      scroll={scroll}
      start={
        tracking && !config && !complete && !remaining && a.pace?.started == null
          ? () => update({ pace: recordEvent(a.pace, count, { type: "start" }) })
          : undefined
      }
    >
      {content}
    </TrainPage>
  );
}
