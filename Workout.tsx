import { SetClock } from "./SetClock";
import { subscribeClock } from "./pace.ts";
import React, { useEffect, useState } from "react";
import { Text, View, TextInput, Alert } from "react-native";
import { Button, s, blue } from "./ui";
import { WidgetCard } from "./CoachChat";
import {
  type Plan,
  type Session,
  type Entry,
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
  p,
  v,
  change,
  coach,
  finish,
}: {
  p: Plan;
  v: Session;
  change: (v: Session, p?: Plan) => void;
  coach: () => void;
  finish: (entries: Entry[]) => void;
}) {
  const i = p.steps.findIndex((a) => a.id === v.current),
    x = p.steps[i];
  const sets = v.sets[v.current] ?? [];
  const load = v.loads?.[v.current];
  const confirmWeight = (kg: number | null) =>
    change({ ...v, loads: { ...v.loads, [v.current]: kg } });
  const [count, setCount] = useState(
    String(x.kind === "sets" ? (x.repsPerSet ?? 0) : (x.target ?? 0)),
  );
  const [weightText, setWeightText] = useState<string>();
  const invalidWeight =
    weightText !== undefined && Number.isNaN(parseWeight(weightText));
  const weightLabel = x.assisted ? "Assistance (kg)" : "Weight (kg)";
  const [, tick] = useState(0);
  const left = v.rest ? timerLeft(v.rest) : 0;
  useEffect(() => {
    if (!left && !v.timer?.until) return;
    return subscribeClock(() => tick((n) => n + 1));
  }, [!!left, v.timer?.until]);
  const entries = summary(p, v);
  const patch = (updates: Partial<typeof x>) =>
    change(v, {
      ...p,
      steps: p.steps.map((a) => (a === x ? { ...a, ...updates } : a)),
    });
  const input = (
    title: string,
    value: number | undefined,
    apply: (n: number) => void,
  ) => (
    <View style={s.row}>
      <Text style={[s.text, { flex: 1 }]}>{title}</Text>
      <TextInput
        key={String(value)}
        style={[s.field, { width: 110 }]}
        keyboardType="decimal-pad"
        defaultValue={value?.toString()}
        placeholder="—"
        onEndEditing={(e) => {
          const str = e.nativeEvent.text.trim().replace(",", ".");
          if (str && Number.isFinite(+str) && +str >= 0) apply(+str);
        }}
      />
    </View>
  );
  if (v.review || v.done.includes(v.current))
    return (
      <View style={s.stack}>
        <Text style={s.title}>Review workout</Text>
        <Text style={s.sub}>
          Only completed sets and timed exercises will be saved.
        </Text>
        {entries.map((a, j) => (
          <Text key={j} style={s.text}>
            {describe(a)}
          </Text>
        ))}
        <Button
          tone="primary"
          label="Save to log"
          disabled={!entries.length}
          onPress={() => finish(entries)}
        />
        {p.steps.some((a) => !v.done.includes(a.id!)) && (
          <Button
            label="Continue workout"
            onPress={() =>
              change({
                ...v,
                review: false,
                current: v.done.includes(v.current)
                  ? p.steps.find((a) => !v.done.includes(a.id!))!.id!
                  : v.current,
              })
            }
          />
        )}
        <Button
          tone="danger"
          label="Discard session"
          onPress={() =>
            Alert.alert(
              "Discard workout progress?",
              "The plan will remain in chat.",
              [
                { text: "Cancel" },
                { text: "Discard", onPress: () => finish([]) },
              ],
            )
          }
        />
      </View>
    );
  const n = Number(count);
  return (
    <View style={s.stack}>
      <Text style={{ color: blue, fontWeight: "800" }}>
        {p.title} · {i + 1} / {p.steps.length}
      </Text>
      <Text style={s.title}>{x.label}</Text>
      {!!x.details && <Text style={s.sub}>{x.details}</Text>}
      {x.kind === "timer" ? (
        <>
          <WidgetCard
            disabled={false}
            widget={v.timer ?? x}
            update={(timer) => change({ ...v, timer })}
          />
          <Button
            label="Complete exercise"
            tone="primary"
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
        <>
          {sets.length > 0 && (
            <Text style={s.sub}>
              {sets
                .map(
                  (a, j) =>
                    "Set " +
                    (j + 1) +
                    " · " +
                    a.reps +
                    " reps" +
                    (a.kg != null ? " @ " + a.kg + " kg" : ""),
                )
                .join("\n")}
            </Text>
          )}
          {left > 0 ? (
            <View style={s.hero}>
              <Text style={s.white}>Rest · Next up, set {sets.length + 1}</Text>
              <Text style={s.big}>
                {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
              </Text>
              <View style={s.row}>
                <Button
                  label="+15s"
                  onPress={() =>
                    change(sessionEvent(v, { type: "extend", ms: 15000 }))
                  }
                />
                <Button
                  tone="gold"
                  label="Skip rest"
                  onPress={() => change(sessionEvent(v, { type: "skip" }))}
                />
              </View>
            </View>
          ) : (
            <View style={s.hero}>
              <Text style={s.white}>
                {x.kind === "sets"
                  ? "Set " + (sets.length + 1) + " of " + x.target
                  : x.target === null
                    ? "To failure"
                    : "Reps"}
                {load != null ? " / " + load + " kg" : " / Weight unknown"}
              </Text>
              <View style={s.row}>
                <Button
                  label="−"
                  onPress={() => setCount(String(Math.max(0, n - 1)))}
                />
                <TextInput
                  accessibilityLabel="Reps"
                  selectTextOnFocus
                  keyboardType="number-pad"
                  style={[s.big, { flex: 1, textAlign: "center" }]}
                  value={count}
                  onChangeText={(t) =>
                    setCount(t.replace(/\D/g, "").slice(0, 4))
                  }
                />
                <Button label="+" onPress={() => setCount(String(n + 1))} />
              </View>
              <SetClock
                pace={v.pace?.[v.current]}
                dispatch={(event) => change(sessionEvent(v, event))}
              />
              <Button
                label="Complete set"
                tone="gold"
                disabled={!n || invalidWeight}
                onPress={() => change(completeSet(p, v, n))}
              />
            </View>
          )}
          <View style={s.row}>
            <Text style={[s.text, { flex: 1 }]}>{weightLabel}</Text>
            <TextInput
              accessibilityLabel={weightLabel}
              style={[s.field, { width: 110 }]}
              keyboardType="decimal-pad"
              selectTextOnFocus
              value={weightText ?? String(load ?? "")}
              onChangeText={(text) => {
                setWeightText(text);
                const kg = parseWeight(text);
                if (!Number.isNaN(kg)) confirmWeight(kg);
              }}
              onBlur={() => {
                if (!invalidWeight) setWeightText(undefined);
              }}
            />
          </View>
          {x.kg != null && x.kg !== load && (
            <Button
              label={"Use suggested " + x.kg + " kg"}
              onPress={() => {
                setWeightText(undefined);
                confirmWeight(x.kg!);
              }}
            />
          )}
          {invalidWeight && (
            <Text style={s.sub}>
              Enter a non-negative weight or leave it blank.
            </Text>
          )}
          {x.kind === "sets" && (
            <>
              {input("Rest (seconds)", x.restSeconds ?? 60, (t) =>
                patch({ restSeconds: Math.min(900, Math.round(t)) }),
              )}
              {input("Total sets", x.target!, (t) =>
                patch({
                  target: Math.max(
                    sets.length + 1,
                    Math.min(100, Math.round(t)),
                  ),
                }),
              )}
            </>
          )}
        </>
      )}
      <View style={s.row}>
        <Button label="Ask Coach" onPress={coach} />
        <Button
          label="Skip exercise"
          onPress={() => change(advance(p, v, false))}
        />
      </View>
      <Text style={s.h}>Workout order</Text>
      {p.steps.map((a, j) => (
        <View key={a.id} style={s.row}>
          <View style={{ flex: 1 }}>
            <Button
              label={
                (v.done.includes(a.id!) ? "✓ " : i === j ? "• " : "") + a.label
              }
              disabled={!!v.timer || v.done.includes(a.id!)}
              onPress={() =>
                change({
                  ...sessionEvent(v, { type: "leave" }),
                  current: a.id!,
                })
              }
            />
          </View>
          {j > 0 && (
            <Button
              label="↑"
              onPress={() => {
                const steps = [...p.steps];
                [steps[j - 1], steps[j]] = [steps[j], steps[j - 1]];
                change(v, { ...p, steps });
              }}
            />
          )}
        </View>
      ))}
      <Button
        label="Review & finish"
        onPress={() => change({ ...v, review: true })}
      />
    </View>
  );
}
