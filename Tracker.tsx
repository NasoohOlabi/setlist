import { syncAlert } from "./alerts";
import React, { useEffect, useState } from "react";
import { View, Text } from "react-native";
import { Button, Field, s, gold, ink } from "./ui";
import { read, write } from "./store";
import { timerLeft, today, type Entry } from "./training";

const empty = {
  sets: [] as number[],
  until: 0,
  date: "",
  exercise: "Pull-ups",
  kg: "25",
  assisted: true,
  rest: "60",
  reps: "5",
  target: "5",
};
export function clearTracker() {
  const current = read("active", empty);
  write("active", { ...current, sets: [], until: 0, date: "" });
  if (current.until) syncAlert("train-rest", current.exercise);
}
export function Tracker({
  edit,
}: {
  edit: (v: Entry, active?: boolean) => void;
}) {
  const [a, set] = useState(() => read("active", empty));
  const [now, tick] = useState(Date.now);
  const [config, configure] = useState(false);
  const remaining = timerLeft(a.until, now);
  useEffect(() => {
    if (!a.until) return;
    const handle = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(handle);
  }, [a.until]);
  function update(patch: Partial<typeof a>) {
    const next = { ...a, ...patch };
    write("active", next);
    if (a.until !== next.until)
      syncAlert("train-rest", "Rest over ? " + next.exercise, next.until);
    set(next);
    tick(Date.now());
  }
  const count = a.sets.length;
  const valid = (n: string) => Number.isInteger(+n) && +n > 0;
  const ready =
    valid(a.target) &&
    +a.target <= 30 &&
    valid(a.rest) &&
    a.exercise.trim() &&
    Number.isFinite(+a.kg) &&
    +a.kg >= 0;
  const complete = count >= +a.target;
  function review() {
    edit(
      {
        kind: "strength",
        date: a.date,
        exercise: a.exercise,
        sets: a.sets,
        kg: a.kg.trim() ? +a.kg : null,
        assisted: a.assisted,
        notes: "Rest target " + a.rest + " s",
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
            set={(exercise) => update({ exercise })}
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
          <View style={s.hero}>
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
                <Button label="End rest" onPress={() => update({ until: 0 })} />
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
                  <Text style={s.big}>{a.reps} reps</Text>
                  <Button
                    label="+"
                    onPress={() => update({ reps: String(+a.reps + 1) })}
                  />
                </View>
                <Button
                  tone="gold"
                  label="Log set"
                  disabled={!ready}
                  onPress={() =>
                    update({
                      date: a.date || today(),
                      sets: [...a.sets, +a.reps],
                      until:
                        count + 1 < +a.target ? Date.now() + 1000 * +a.rest : 0,
                    })
                  }
                />
              </>
            )}
          </View>
          {!!count && (
            <>
              <Text style={s.sub}>{a.date} · Unsaved sets kept on device</Text>
              <View style={s.row}>
                <Button
                  label="Undo set"
                  onPress={() =>
                    update({
                      sets: a.sets.slice(0, -1),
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
