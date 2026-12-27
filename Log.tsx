import React from "react";
import { Alert, FlatList, Text, View, Pressable } from "react-native";
import { blue, ice, s } from "./ui";
import { journalNotes, describe, today, type Row } from "./training";
import { partLabel, elapsed } from "./pace.ts";

export function Log({
  ref,
  rows,
  edit,
  remove,
}: {
  ref: React.Ref<FlatList<Row>>;
  rows: Row[];
  edit: (row: Row) => void;
  remove: (id: string) => void;
}) {
  const currentDate = today();
  return (
    <FlatList
      ref={ref}
      data={rows}
      keyExtractor={(row) => row.id}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 30 }}
      ListHeaderComponent={<Text style={[s.title, { marginBottom: 16 }]}>Training log</Text>}
      ListEmptyComponent={
        <Text style={s.sub}>
          Your completed workouts will appear here. Start a set in Train or
          import a backup in Settings.
        </Text>
      }
      renderItem={({ item: row, index: i }) => {
        const { data } = row;
        const title =
          data.kind === "strength"
            ? data.exercise
            : data.kind === "note"
              ? "Training note"
              : "Treadmill";
        return (
          <View style={{ gap: 16, marginTop: i === 0 ? 0 : 16 }}>
            {rows[i - 1]?.data.date !== data.date && (
              <Text
                style={[
                  s.sub,
                  { color: blue, fontWeight: "800", marginTop: 8 },
                ]}
              >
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
            )}
            <View
              style={{
                backgroundColor: "white",
                borderRadius: 20,
                padding: 16,
                gap: 12,
              }}
            >
              <View style={s.row}>
                <Text style={[s.h, { flex: 1 }]}>{title}</Text>
                <Pressable
                  hitSlop={8}
                  accessibilityRole="button"
                  onPress={() => edit(row)}
                >
                  <Text
                    style={{ color: blue, fontSize: 16, fontWeight: "700" }}
                  >
                    Edit
                  </Text>
                </Pressable>
              </View>
              {data.kind === "strength" ? (
                <>
                  <Text style={s.sub}>
                    {data.sets.length} {data.sets.length === 1 ? "set" : "sets"}{" "}
                    / {data.sets.reduce((sum, n) => sum + n, 0)} reps
                    {data.assisted ? "   /   Assisted" : ""}
                  </Text>
                  {data.sets.map((reps, j) => {
                    const e = data.efforts?.[j];
                    const kg = e ? e.kg : data.kg;
                    return (
                      <View
                        key={j}
                        style={{
                          gap: 4,
                          borderTopWidth: 1,
                          borderColor: ice,
                          paddingTop: 10,
                        }}
                      >
                        <View style={s.row}>
                          <Text style={[s.sub, { width: 46 }]}>
                            Set {j + 1}
                          </Text>
                          <Text
                            style={[s.text, { flex: 1, fontWeight: "700" }]}
                          >
                            {e?.parts
                              ? partLabel(e.parts)
                              : reps +
                                " reps" +
                                (kg != null ? "  /  " + kg + " kg" : "")}
                          </Text>
                          {e?.started != null && (
                            <Text
                              style={[
                                s.text,
                                { color: blue, fontVariant: ["tabular-nums"] },
                              ]}
                            >
                              {elapsed(e.started, e.finished)}
                            </Text>
                          )}
                        </View>
                        {e?.restEnded != null && (
                          <Text style={s.sub}>
                            Rest {elapsed(e.finished, e.restEnded)}
                            {e.skipped ? " (ended early)" : ""}
                            {e.restUntil != null
                              ? "   /   Target " +
                                elapsed(e.finished, e.restUntil)
                              : ""}
                          </Text>
                        )}
                        {!!e?.reason && <Text style={s.sub}>{e.reason}</Text>}
                      </View>
                    );
                  })}
                  {!!journalNotes(data) && (
                    <Text style={s.sub}>{journalNotes(data)}</Text>
                  )}
                </>
              ) : (
                <Text style={s.text}>
                  {data.kind === "note"
                    ? data.notes
                    : describe(data).replace(/^Treadmill\s+\/\s+/, "")}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                hitSlop={6}
                style={{ alignSelf: "flex-end" }}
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
              >
                <Text style={[s.sub, { color: "#94221F" }]}>Delete</Text>
              </Pressable>
            </View>
          </View>
        );
      }}
    />
  );
}
