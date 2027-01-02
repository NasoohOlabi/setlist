import React from "react";
import { Alert, FlatList, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  PageTitle,
  Group,
  Button,
  Pressable,
  s,
  blue,
  color,
  size,
  space,
  radius,
} from "./ui";
import { journalNotes, describe, today, type Entry, type Row } from "./training";
import { partLabel, elapsed } from "./pace.ts";

function daySummary(rows: Row[], date: string) {
  let sets = 0,
    reps = 0,
    minutes = 0,
    count = 0;
  for (const r of rows) {
    if (r.data.date !== date) continue;
    count++;
    if (r.data.kind === "strength") {
      sets += r.data.sets.length;
      reps += r.data.sets.reduce((a, b) => a + b, 0);
    } else if (r.data.kind === "treadmill") {
      minutes += r.data.minutes;
    }
  }
  const parts = [
    sets ? sets + (sets === 1 ? " set" : " sets") : "",
    reps ? reps + " reps" : "",
    minutes ? minutes + " min" : "",
  ].filter(Boolean);
  return parts.length
    ? parts.join(" · ")
    : count + (count === 1 ? " entry" : " entries");
}

export function Log({
  ref,
  rows,
  edit,
  add,
  remove,
}: {
  ref: React.Ref<FlatList<Row>>;
  rows: Row[];
  edit: (row: Row) => void;
  add?: (entry: Entry) => void;
  remove: (id: string) => void;
}) {
  const currentDate = today();
  const quickAdd = add
    ? [
        {
          label: "Log treadmill",
          short: "Treadmill",
          icon: "walk-outline" as const,
          entry: (): Entry => ({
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
          label: "Log strength exercise",
          short: "Strength",
          icon: "barbell-outline" as const,
          entry: (): Entry => ({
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
          label: "Log training note",
          short: "Note",
          icon: "document-text-outline" as const,
          entry: (): Entry => ({ kind: "note", date: today(), notes: "" }),
        },
      ]
    : [];
  return (
    <FlatList
      ref={ref}
      data={rows}
      keyExtractor={(row) => row.id}
      contentContainerStyle={s.page}
      ListHeaderComponent={
        <View style={{ gap: space.sm }}>
          <PageTitle>Training log</PageTitle>
          {quickAdd.length > 0 && (
            <View style={[s.row, { gap: space.xs }]}>
              {quickAdd.map(({ label, short, icon, entry }) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  onPress={() => add!(entry())}
                  style={[
                    s.row,
                    {
                      flex: 1,
                      justifyContent: "center",
                      gap: space.xs,
                      paddingHorizontal: space.sm,
                      borderRadius: radius.medium,
                      backgroundColor: color.surface,
                      borderWidth: 1,
                      borderColor: color.cardBorder,
                    },
                  ]}
                >
                  <Ionicons accessible={false} name={icon} size={17} color={blue} />
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: size.caption,
                      fontWeight: "600",
                      color: color.ink,
                    }}
                  >
                    + {short}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      }
      ListEmptyComponent={
        <Group>
          <Text style={s.sub}>
            Your completed workouts will appear here. Start a set in Train, log
            an entry above, or import a backup in Settings.
          </Text>
        </Group>
      }
      renderItem={({ item: row, index: i }) => {
        const { data } = row;
        const title =
          data.kind === "strength"
            ? data.exercise
            : data.kind === "note"
              ? "Training note"
              : "Treadmill";
        const newDay = rows[i - 1]?.data.date !== data.date;
        return (
          <View style={{ gap: space.xs }}>
            {newDay && (
              <View
                style={[
                  s.row,
                  {
                    justifyContent: "space-between",
                    marginTop: i > 0 ? space.sm : 0,
                    paddingHorizontal: space.xs,
                  },
                ]}
              >
                <Text style={[s.label, { fontWeight: "700" }]}>
                  {data.date === currentDate
                    ? "Today"
                    : new Date(data.date + "T12:00:00").toLocaleDateString(
                        "en-US",
                        {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        },
                      )}
                </Text>
                <Text style={s.meta}>{daySummary(rows, data.date)}</Text>
              </View>
            )}
            <Group>
              <View style={[s.row, { gap: space.xs }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.h}>{title}</Text>
                  {data.kind === "strength" && (
                    <Text style={s.meta}>
                      {data.sets.length}{" "}
                      {data.sets.length === 1 ? "set" : "sets"} /{" "}
                      {data.sets.reduce((sum, n) => sum + n, 0)} reps
                      {data.assisted ? " · Assisted" : ""}
                    </Text>
                  )}
                </View>
                <Button
                  compact
                  tone="plain"
                  label="Edit"
                  hint={"Edit " + title}
                  onPress={() => edit(row)}
                />
                <Button
                  compact
                  tone="danger"
                  label="Delete"
                  hint={"Delete " + title}
                  onPress={() =>
                    Alert.alert("Delete workout?", describe(data), [
                      { text: "Cancel" },
                      {
                        text: "Delete",
                        style: "destructive",
                        onPress: () => remove(row.id),
                      },
                    ])
                  }
                />
              </View>
              {data.kind === "strength" ? (
                <>
                  {data.sets.map((reps, j) => {
                    const e = data.efforts?.[j];
                    const kg = e ? e.kg : data.kg;
                    return (
                      <View
                        key={j}
                        style={{
                          gap: 2,
                          borderTopWidth: 1,
                          borderColor: color.divider,
                          paddingTop: space.xs,
                        }}
                      >
                        <View style={s.row}>
                          <Text style={[s.meta, { width: 42, fontWeight: "600" }]}>
                            Set {j + 1}
                          </Text>
                          <Text
                            style={[
                              s.text,
                              {
                                flex: 1,
                                fontSize: size.secondary,
                                fontWeight: "700",
                              },
                            ]}
                          >
                            {e?.parts
                              ? partLabel(e.parts)
                              : reps +
                                " reps" +
                                (kg != null ? " · " + kg + " kg" : "")}
                          </Text>
                          {e?.started != null && (
                            <Text
                              style={[
                                s.label,
                                {
                                  fontSize: size.caption,
                                  fontVariant: ["tabular-nums"],
                                },
                              ]}
                            >
                              {elapsed(e.started, e.finished)}
                            </Text>
                          )}
                        </View>
                        {e?.restEnded != null && (
                          <Text style={s.meta}>
                            Rest {elapsed(e.finished, e.restEnded)}
                            {e.skipped ? " (early)" : ""}
                            {e.restUntil != null
                              ? " / target " + elapsed(e.finished, e.restUntil)
                              : ""}
                          </Text>
                        )}
                        {!!e?.reason && <Text style={s.meta}>{e.reason}</Text>}
                      </View>
                    );
                  })}
                  {!!journalNotes(data) && (
                    <Text style={[s.meta, { paddingTop: 2 }]}>
                      {journalNotes(data)}
                    </Text>
                  )}
                </>
              ) : (
                <Text style={[s.text, { fontSize: size.secondary }]}>
                  {data.kind === "note"
                    ? data.notes
                    : describe(data).replace(/^Treadmill\s+\/\s+/, "")}
                </Text>
              )}
            </Group>
          </View>
        );
      }}
    />
  );
}
