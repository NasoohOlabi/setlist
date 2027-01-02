import React, { useState } from "react";
import { Text, View, Alert } from "react-native";
import { PageTitle, Group, Button, Field, IconButton, useBackHandler, s, space } from "./ui";
import {
  journalNotes,
  weightSummary,
  entry,
  parseWeight,
  type Entry,
} from "./training";

export function Editor({
  initial,
  done,
  cancel,
}: {
  initial: Entry;
  done: (v: Entry) => void;
  cancel: () => void;
}) {
  const [values, set] = useState<Record<string, string>>(
    Object.fromEntries(
      Object.entries({ ...initial, notes: journalNotes(initial) }).map(
        ([k, v]) => [k, String(v ?? "")],
      ),
    ),
  );
  const [loads, setLoads] = useState(() =>
    initial.kind === "strength"
      ? initial.efforts?.map((e) => String(e?.kg ?? ""))
      : undefined,
  );
  const [segments, setSegments] = useState(() =>
    initial.kind === "strength"
      ? initial.efforts?.map((e) => e?.parts?.map((p) => String(p.kg)))
      : undefined,
  );
  const field = (k: string, label: string, numeric = false) => (
    <Field
      key={k}
      label={label}
      value={values[k]}
      set={(v) => set({ ...values, [k]: v })}
      numeric={numeric}
      multi={k === "notes"}
    />
  );
  const num = (k: string) => (values[k].trim() ? Number(values[k]) : null);
  function submit() {
    const data: any = { ...values };
    if (initial.kind === "strength") {
      data.kg = parseWeight(values.kg);
      delete data.efforts;
      data.assisted = values.assisted === "true";
      data.sets = values.sets
        .trim()
        .split(/[,\s]+/)
        .map(Number);
      if (initial.efforts && loads) {
        if (
          initial.efforts.some(
            (e, i) =>
              e?.parts &&
              e.parts.reduce((n, p) => n + p.reps, 0) !== data.sets[i],
          )
        )
          return Alert.alert(
            "Keep the rep total for split sets",
            "Adjust each weight below. Split reps must add up to the set total.",
          );
        data.efforts = data.sets.map((_: number, i: number) => {
          const e = initial.efforts?.[i];
          if (e?.parts)
            return {
              ...e,
              parts: e.parts.map((p, j) => ({
                ...p,
                kg: parseWeight(segments![i]![j]),
              })),
            };
          return e ? { ...e, kg: parseWeight(loads[i]) } : null;
        });
        const weights = weightSummary(
          data.sets.map((reps: number, i: number) => ({
            reps,
            kg: data.efforts[i]?.kg,
            parts: data.efforts[i]?.parts,
          })),
        );
        data.kg = weights.kg;
        data.notes = [weights.notes, values.notes].filter(Boolean).join("\n");
      }
    }
    if (initial.kind === "treadmill")
      for (const k of [
        "minutes",
        "speed",
        "peak",
        "moderate",
        "vigorous",
        "incline",
      ])
        data[k] = num(k);
    const result = entry.safeParse(data);
    if (!result.success)
      return Alert.alert(
        "Check your entry",
        "Use a real date and positive reps or minutes. Zone minutes must fit the workout. Leave unknown numbers blank.",
      );
    done(result.data);
  }
  useBackHandler(() => {
    cancel();
    return true;
  });
  return (
    <View style={s.stack}>
      <PageTitle
        left={
          <IconButton
            icon="arrow-back"
            tone="soft"
            accessibilityLabel="Back"
            onPress={cancel}
          />
        }
      >
        Review workout
      </PageTitle>
      <Group>
        {field("date", "Date (YYYY-MM-DD)")}
        {initial.kind === "strength" && (
          <>
            {field("exercise", "Exercise")}
            {field("sets", "Reps per set, separated by commas")}
            {loads && initial.efforts ? (
              (() => {
                const items: React.ReactNode[] = [];
                initial.efforts.forEach((e, i) => {
                  if (e?.parts) {
                    e.parts.forEach((part, j) => {
                      items.push(
                        <Field
                          key={i + "-" + j}
                          numeric
                          label={
                            "Set " + (i + 1) + " / " + part.reps + " reps (kg)"
                          }
                          value={segments![i]![j]}
                          set={(value) =>
                            setSegments(
                              segments!.map((group, a) =>
                                a !== i
                                  ? group
                                  : group?.map((old, b) =>
                                      b === j ? value : old,
                                    ),
                              ),
                            )
                          }
                        />,
                      );
                    });
                  } else if (e) {
                    items.push(
                      <Field
                        key={i}
                        numeric
                        label={"Set " + (i + 1) + " weight (kg)"}
                        value={loads[i]}
                        set={(value) =>
                          setLoads(
                            loads.map((old, j) => (j === i ? value : old)),
                          )
                        }
                      />,
                    );
                  }
                });
                const pairs: React.ReactNode[][] = [];
                for (let k = 0; k < items.length; k += 2)
                  pairs.push(items.slice(k, k + 2));
                return (
                  <View style={{ gap: space.sm }}>
                    {pairs.map((pair, rowIdx) => (
                      <View key={rowIdx} style={s.row}>
                        {pair.map((node, colIdx) => (
                          <View key={colIdx} style={{ flex: 1 }}>
                            {node}
                          </View>
                        ))}
                      </View>
                    ))}
                  </View>
                );
              })()
            ) : (
              field("kg", "Weight (kg)", true)
            )}
            <Button
              label={
                values.assisted === "true"
                  ? "Assistance ✓  ·  Switch to load"
                  : "Load ✓  ·  Switch to assistance"
              }
              onPress={() =>
                set({ ...values, assisted: String(values.assisted !== "true") })
              }
            />
          </>
        )}
        {initial.kind === "treadmill" && (
          <>
            <View style={s.row}>
              {field("minutes", "Minutes", true)}
              {field("speed", "km/h", true)}
            </View>
            <View style={s.row}>
              {field("incline", "Incline %", true)}
              {field("peak", "Peak bpm", true)}
            </View>
            <View style={s.row}>
              {field("moderate", "Moderate min", true)}
              {field("vigorous", "Vigorous min", true)}
            </View>
            <Text style={s.meta}>
              Slow to a walk for two minutes before stepping off.
            </Text>
          </>
        )}
        {field("notes", "Notes")}
      </Group>
      <View style={s.row}>
        <Button fill label="Cancel" onPress={cancel} />
        <Button fill label="Save workout" tone="primary" onPress={submit} />
      </View>
    </View>
  );
}
