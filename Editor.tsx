import React, { useState } from "react";
import { Text, View, Alert } from "react-native";
import { Button, Field, s } from "./ui";
import { entry, type Entry } from "./training";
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
      Object.entries(initial).map(([k, v]) => [k, String(v ?? "")]),
    ),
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
      data.kg = num("kg");
      data.assisted = values.assisted === "true";
      data.sets = values.sets
        .trim()
        .split(/[,\s]+/)
        .map(Number);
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
  return (
    <View style={s.stack}>
      <Text style={s.h}>Review workout</Text>
      {field("date", "Date (YYYY-MM-DD)")}
      {initial.kind === "strength" && (
        <>
          {field("exercise", "Exercise")}
          {field("sets", "Reps per set, separated by commas")}
          {field("kg", "Weight (kg)", true)}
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
          <Text style={s.sub}>
            Slow to a walk for two minutes before stepping off.
          </Text>
        </>
      )}
      {field("notes", "Notes")}
      <Button label="Save workout" tone="primary" onPress={submit} />
      <Button label="Cancel" onPress={cancel} />
    </View>
  );
}
