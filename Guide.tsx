import React, { useState } from "react";
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Field, blue, ice, s } from "./ui";
import {
  alternatives,
  brochure,
  catalog,
  groups,
  models,
  gymModels,
  machineLabel,
  modelFor,
  modelFromLabel,
  replacementOptions,
  type Model,
} from "./catalog.ts";
import {
  selectionModels,
  stackDiagrams,
  guideIds,
  guides,
  identifyGuide,
  type GuideId,
} from "./guides.ts";
import { Motion } from "./Motion";

function open(url: string) {
  Linking.openURL(url).catch(() =>
    Alert.alert("Could not open link", "Check your connection or browser."),
  );
}
type Swap = { label: string; onPick: (label: string) => void };
export function SelectionLibrary({ swap }: { swap?: Swap }) {
  const [visible, show] = useState(false);
  const [selected, select] = useState<Model>();
  const [query, search] = useState("");
  const source =
    swap &&
    (modelFor(identifyGuide(swap.label) ?? "") ?? modelFromLabel(swap.label));
  const pick = source && alternatives[source]?.[0];
  const results = (swap ? replacementOptions(source) : models).filter((code) =>
    (code + " " + catalog[code].name + " " + catalog[code].group)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const close = () => {
    show(false);
    select(undefined);
    search("");
  };
  const preview = (code: Model) => {
    search("");
    select(code);
  };
  const apply = (code: Model) => {
    const known = guideIds.find((id) => modelFor(id) === code);
    swap?.onPick(known ? guides[known][0] : machineLabel(code));
    close();
  };
  const step = (direction: number) => {
    if (selected)
      select(
        results[
          (results.indexOf(selected) + direction + results.length) %
            results.length
        ],
      );
  };
  return (
    <>
      <Button
        label={
          swap
            ? swap.label.trim()
              ? "Swap exercise"
              : "Choose a machine"
            : "Technogym 3D catalog"
        }
        onPress={() => {
          select(pick);
          show(true);
        }}
      />
      {visible && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => (selected ? select(undefined) : close())}
        >
          <SafeAreaView
            style={{ flex: 1, backgroundColor: "white", paddingHorizontal: 16 }}
          >
            <View
              style={[
                s.row,
                { justifyContent: "space-between", paddingVertical: 8 },
              ]}
            >
              {selected ? (
                <Button
                  label={swap ? "Other machines" : "Catalog"}
                  onPress={() => select(undefined)}
                />
              ) : (
                <Text style={s.h}>
                  {swap ? "Choose a machine" : "Selection"}
                </Text>
              )}
              <Button label="Close" onPress={close} />
            </View>
            {selected ? (
              <ScrollView
                key={selected}
                contentContainerStyle={{ gap: 14, paddingBottom: 24 }}
              >
                <Text style={s.sub}>
                  {selected === pick && "Recommended · "}
                  {catalog[selected].group} ·{" "}
                  {selected === "Radiant" ? "Functional training" : selected}
                </Text>
                <Text style={s.title}>{catalog[selected].name}</Text>
                <Motion key={selected} id={selected} />
                <Text style={s.text}>{catalog[selected].movement}</Text>
                {swap &&
                  selected === "M970" &&
                  (source === "P914" || source === "P924") && (
                    <Text style={s.text}>
                      This keeps the horizontal press while the machine guides
                      the handles. No dumbbells or barbell needed.
                    </Text>
                  )}
                {swap && (
                  <>
                    <Text style={s.sub}>
                      {Object.values<string>(gymModels).includes(selected)
                        ? "On your Power House list."
                        : "Check that your gym has this model."}{" "}
                      Sets, reps and rest stay the same. Weight and notes reset.
                    </Text>
                    <Button
                      tone="primary"
                      label={"Use " + catalog[selected].name}
                      onPress={() => apply(selected)}
                    />
                  </>
                )}
                {!swap &&
                  alternatives[selected]?.map((code, index) => (
                    <Button
                      key={code}
                      label={
                        (index ? "Also try " : "Try ") + machineLabel(code)
                      }
                      onPress={() => preview(code)}
                    />
                  ))}
                {results.length > 1 && (
                  <View style={[s.row, { justifyContent: "space-between" }]}>
                    <Button label="Previous" onPress={() => step(-1)} />
                    <Text style={s.sub}>
                      {results.indexOf(selected) + 1} / {results.length}
                    </Text>
                    <Button label="Next" onPress={() => step(1)} />
                  </View>
                )}
                <Button
                  label={"Brochure · PDF page " + catalog[selected].page}
                  onPress={() =>
                    open(brochure + "#page=" + catalog[selected].page)
                  }
                />
              </ScrollView>
            ) : (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
              >
                <Text style={s.sub}>
                  {swap
                    ? "Choose a replacement for this exercise only."
                    : "Explore " +
                      models.length +
                      " animated models. Your gym list stays unchanged."}
                </Text>
                <Field
                  label="Machine or model number"
                  value={query}
                  set={search}
                />
                {!results.length && (
                  <Text style={s.sub}>No matching models</Text>
                )}
                {groups.map((group) => {
                  const items = results.filter(
                    (code) => catalog[code].group === group,
                  );
                  return items.length ? (
                    <View key={group}>
                      <Text style={[s.h, { marginVertical: 8 }]}>{group}</Text>
                      {items.map((code) => (
                        <Pressable
                          key={code}
                          accessibilityRole="button"
                          accessibilityLabel={"View " + code}
                          onPress={() => select(code)}
                          style={[s.row, s.block]}
                        >
                          <Text style={[s.text, { flex: 1 }]}>
                            {catalog[code].name}
                          </Text>
                          <Text style={{ color: blue, fontWeight: "700" }}>
                            {code === "Radiant" ? "3D" : code} ›
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null;
                })}
              </ScrollView>
            )}
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
export function ExerciseGuide({
  label,
  guideId,
  assisted,
  browse = false,
}: {
  label: string;
  guideId?: GuideId;
  assisted?: boolean;
  browse?: boolean;
}) {
  const match = identifyGuide(label, assisted, guideId);
  const [selected, select] = useState<GuideId | "library" | null>(null);
  if (!match && !browse) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          match ? "How to: " + guides[match][0] : "Browse exercise guides"
        }
        onPress={() => select(match ?? "library")}
        style={({ pressed }) => [
          s.row,
          {
            backgroundColor: pressed ? ice : "white",
            minHeight: 46,
            borderRadius: 12,
            paddingHorizontal: 8,
            marginVertical: 3,
          },
        ]}
      >
        <Text
          numberOfLines={2}
          style={{ flex: 1, fontSize: 14, fontWeight: "600", color: blue }}
        >
          {match ? guides[match][0] : "Browse exercise guides"}
        </Text>
        <Text style={{ color: blue, fontWeight: "700" }}>
          {match ? "3D guide" : "View"} {"\u203a"}
        </Text>
      </Pressable>
      {selected && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => select(null)}
        >
          <SafeAreaView
            style={{ flex: 1, backgroundColor: "white", paddingHorizontal: 16 }}
          >
            <View
              style={[
                s.row,
                { justifyContent: "space-between", paddingVertical: 6 },
              ]}
            >
              <Button
                label="All guides"
                disabled={selected === "library"}
                onPress={() => select("library")}
              />
              <Button label="Close" onPress={() => select(null)} />
            </View>
            {selected === "library" ? (
              <ScrollView>
                <Text style={s.h}>Exercise guides</Text>
                <SelectionLibrary />
                {guideIds.map((k) => (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    onPress={() => select(k)}
                    style={[s.row, { paddingVertical: 12 }]}
                  >
                    <Text style={[s.text, { flex: 1 }]}>{guides[k][0]}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Detail id={selected} />
            )}
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
function Detail({ id }: { id: GuideId }) {
  const [title, setup, cue, video] = guides[id];
  const model = selectionModels[id];
  const technogym = [
    "lat",
    "legPress",
    "chest",
    "extension",
    "legCurl",
    "shoulder",
    "pullup",
    "abs",
    "pec",
    "walk",
    "calf",
    "machineCurl",
    "triceps",
  ].includes(id);
  const watch = () => open("https://www.youtube.com/watch?v=" + video);
  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
      <Text style={s.title}>{title}</Text>
      <Text style={{ fontWeight: "700", color: blue }}>{setup}</Text>
      {model && (
        <Text style={s.sub}>
          Your gym {"\u00b7"} {model}
        </Text>
      )}
      <Text style={s.text}>{cue}</Text>
      <Motion key={id} id={id} />
      <Text style={s.sub}>
        {stackDiagrams.includes(id)
          ? "Set the load with the pin. Log the kg marked on the stack."
          : "Example equipment. Your machine may differ."}
      </Text>
      {!!video && (
        <Button
          tone="primary"
          label={technogym ? "Technogym demo on YouTube" : "Watch on YouTube"}
          onPress={watch}
        />
      )}
      {model && (
        <Button
          label="Compare Selection models (PDF, p. 14)"
          onPress={() => open(brochure + "#page=14")}
        />
      )}
    </ScrollView>
  );
}
