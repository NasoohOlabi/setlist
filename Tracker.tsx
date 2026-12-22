import { focusMachine } from "./Focus";
import { ExerciseGuide } from "./Guide";
import { LoadControl } from "./LoadControl";
import { finishLoad } from "./pace.ts";
import { durableState } from "./runtime.ts";
import { SetClock } from "./SetClock";
import { nowMs, recordEvent, subscribeClock, type Pace } from "./pace.ts";
import { syncAlert } from "./alerts";
import React, { useEffect, useState } from "react";
import { View, Text, TextInput } from "react-native";
import { Button, Field, s, gold, ink } from "./ui";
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
}
export function Tracker({
  edit,
}: {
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
    if (a.until !== next.until)
      syncAlert("train-rest", "Rest over \u2014 " + next.exercise, next.until);
    tick(nowMs());
  }
  const count = a.sets.length;
  const valid = (n: string) => Number.isInteger(+n) && +n > 0;
  const kg = parseWeight(a.kg);
  const ready =
    valid(a.target) &&
    +a.target <= 30 &&
    valid(a.rest) &&
    a.exercise.trim() &&
    !Number.isNaN(kg);
  const complete = count >= +a.target;
  const machine =
    !complete && !remaining ? focusMachine(a.exercise) : undefined;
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
  return (
    <View style={s.stack}>
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <Text style={s.title}>Train</Text>
        <Button
          label={config ? "Close" : "Setup"}
          onPress={() => configure(!config)}
        />
      </View>
      {config ? (
        <View style={s.stack}>
          <Field
            label="Exercise"
            value={a.exercise}
            set={(exercise) =>
              update({
                exercise,
                ...(!count && focusMachine(exercise)
                  ? { assisted: false }
                  : {}),
              })
            }
          />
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
            onPress={() => configure(false)}
          />
        </View>
      ) : (
        <>
          {!machine && (
            <ExerciseGuide label={a.exercise} assisted={a.assisted} browse />
          )}
          {!complete && (
            <LoadControl
              live={
                machine
                  ? {
                      id: machine,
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
                    }
                  : undefined
              }
              value={a.kg}
              set={(kg) => update({ kg })}
              assisted={a.assisted}
              resting={remaining > 0}
              parts={a.pace?.parts}
              split={(part, next) =>
                update({
                  kg: String(next),
                  pace: recordEvent(a.pace, count, { type: "split", part }),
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
          {machine ? (
            <ExerciseGuide label={a.exercise} />
          ) : (
            <View style={[s.hero, { gap: 10, padding: 14 }]}>
              <Text style={s.white}>
                {a.exercise}{" "}
                {a.kg
                  ? " /  " + a.kg + " kg " + (a.assisted ? "assist" : "load")
                  : ""}
              </Text>
              <View style={[s.row, { gap: 6, flexWrap: "wrap" }]}>
                {Array.from(
                  { length: Math.min(30, Math.max(count, +a.target || 0)) },
                  (_, i) => (
                    <View
                      key={i}
                      style={{
                        flexGrow: 1,
                        minWidth: 28,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: i < count ? gold : "#355AC6",
                      }}
                    >
                      <Text
                        style={[
                          s.white,
                          {
                            textAlign: "center",
                            color: i < count ? ink : "white",
                          },
                        ]}
                      >
                        {a.sets[i] ?? "–"}
                      </Text>
                    </View>
                  ),
                )}
              </View>
              {remaining > 0 ? (
                <>
                  <Text style={s.white}>Rest before set {count + 1}</Text>
                  <Text style={s.big}>
                    {Math.floor(remaining / 60)}:
                    {String(remaining % 60).padStart(2, "0")}
                  </Text>
                  <Button
                    label="End rest"
                    onPress={() =>
                      update({
                        until: 0,
                        pace: recordEvent(a.pace, count, { type: "skip" }),
                      })
                    }
                  />
                </>
              ) : complete && count ? (
                <>
                  <Text style={s.big}>
                    {a.sets.reduce((x, y) => x + y, 0)} reps
                  </Text>
                  <Button tone="gold" label="Review sets" onPress={review} />
                </>
              ) : (
                <>
                  <Text style={s.white}>
                    Set {count + 1} of {a.target} / {a.rest}s rest
                  </Text>
                  <View style={[s.row, { justifyContent: "space-between" }]}>
                    <Button
                      label="−"
                      onPress={() =>
                        update({ reps: String(Math.max(1, +a.reps - 1)) })
                      }
                    />
                    {a.pace?.parts?.length ? (
                      <TextInput
                        accessibilityLabel="Remaining reps"
                        selectTextOnFocus
                        keyboardType="number-pad"
                        value={a.reps}
                        style={[
                          s.big,
                          { flex: 1, textAlign: "center", fontSize: 36 },
                        ]}
                        onChangeText={(text) =>
                          update({ reps: text.replace(/\D/g, "").slice(0, 4) })
                        }
                      />
                    ) : (
                      <Text style={s.big}>{a.reps} reps</Text>
                    )}
                    <Button
                      label="+"
                      onPress={() => update({ reps: String(+a.reps + 1) })}
                    />
                  </View>
                  <SetClock
                    pace={a.pace}
                    dispatch={(event) =>
                      update({
                        pace: recordEvent(a.pace, count, event),
                        until: 0,
                      })
                    }
                  />
                  <Button
                    tone="gold"
                    label="Log set"
                    disabled={disabled}
                    onPress={logSet}
                  />
                </>
              )}
            </View>
          )}
          {!!count && (
            <>
              <Text style={s.sub}>{a.date} · Unsaved sets kept on device</Text>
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
                {!complete && <Button label="Finish early" onPress={review} />}
              </View>
            </>
          )}
          {!ready && (
            <Text style={s.sub}>
              Check exercise, weight, sets and rest in Setup.
            </Text>
          )}
          <Text style={s.h}>Add to log</Text>
          <Button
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
            label="Other strength exercise"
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
            label="Training note"
            onPress={() => edit({ kind: "note", date: today(), notes: "" })}
          />
        </>
      )}
    </View>
  );
}
