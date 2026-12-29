import Ionicons from "@expo/vector-icons/Ionicons";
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
  availability,
  workoutModel,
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
type Swap = {
  label: string;
  splitSets?: number;
  remaining?: boolean;
  onPick: (label: string, second?: string) => void;
};
export function SelectionLibrary({ swap }: { swap?: Swap }) {
  const [visible, show] = useState(false);
  const [selected, select] = useState<Model>();
  const [first, stage] = useState<Model>();
  const [query, search] = useState("");
  const source =
    swap &&
    (workoutModel(swap.label) ?? modelFor(identifyGuide(swap.label) ?? "") ?? modelFromLabel(swap.label));
  const pick = source && alternatives[source]?.[0];
  const results = (swap ? replacementOptions(source) : models).filter((code) =>
    code !== first && (code + " " + (code === "M913" ? "Pec deck " : "") + catalog[code].name + " " + catalog[code].group)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const close = () => {
    stage(undefined);
    show(false);
    select(undefined);
    search("");
  };
  const preview = (code: Model) => {
    search("");
    select(code);
  };
  const labelFor = (code: Model) => {
    const known = guideIds.find((id) => modelFor(id) === code);
    return known ? guides[known][0] : machineLabel(code);
  };
  const apply = (code: Model) => {
    swap?.onPick(labelFor(first ?? code), first ? labelFor(code) : undefined);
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
              ? swap.remaining ? "Swap remaining sets" : "Swap exercise"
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
                  {swap ? "Choose a machine" : "Equipment"}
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
                  {availability(selected)} {"\u00b7"}{" "}
                  {selected === pick && "Recommended · "}
                  {catalog[selected].group} ·{" "}
                  {selected.startsWith("Pure") ? "Plate loaded" : selected}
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
                      {first && swap.splitSets
                        ? Math.ceil(swap.splitSets / 2) + " sets of " + catalog[first].name +
                          " + " + Math.floor(swap.splitSets / 2) + " sets of " + catalog[selected].name + "."
                        : "Remaining sets, reps and rest stay the same."}
                      {" "}Weight and notes reset.
                    </Text>
                    <Button
                      tone="primary"
                      label={first ? "Use both exercises" : "Use " + catalog[selected].name}
                      onPress={() => apply(selected)}
                    />
                    {!!swap.splitSets && !first && (
                      <Button label="Split sets with another exercise" onPress={() => {
                        stage(selected);
                        search("");
                        select(undefined);
                      }} />
                    )}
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
                {selected.startsWith("Pure") && (
                  <Button label="Pure Strength photos" onPress={() =>
                    open("https://www.technogym.com/en-INT/category/pure-strength/")} />
                )}
                {!!catalog[selected].page && <Button
                  label={"Brochure · PDF page " + catalog[selected].page}
                  onPress={() =>
                    open(brochure + "#page=" + catalog[selected].page)
                  }
                />}
              </ScrollView>
            ) : (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
              >
                <Text style={s.sub}>
                  {first ? "Choose a second exercise to pair with " + catalog[first].name : swap
                    ? "Choose a replacement for this exercise only."
                    : "Explore " +
                      models.length +
                      " animated models. Your gym list stays unchanged."}
                </Text>
                {first && <Button label="Cancel split" onPress={() => { preview(first); stage(undefined); }} />}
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
                            {catalog[code].name}{"\n"}<Text style={s.sub}>{availability(code)}</Text>
                          </Text>
                          <Text style={{ color: blue, fontWeight: "700" }}>
                            {code === "Radiant" || code.startsWith("Pure") ? "3D" : code} ›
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
  compact = false,
}: {
  label: string;
  guideId?: GuideId;
  assisted?: boolean;
  browse?: boolean;
  compact?: boolean;
}) {
  const model = workoutModel(label);
  const match = model ? undefined : identifyGuide(label, assisted, guideId);
  const name = model ? catalog[model].name : match && guides[match][0];
  const [selected, select] = useState<GuideId | "model" | "library" | null>(null);
  if (!name && !browse) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          name ? "How to: " + name : "Browse exercise guides"
        }
        onPress={() => select(model ? "model" : match ?? "library")}
        style={({ pressed }) => [
          s.row,
          {
            backgroundColor: pressed ? ice : "white",
            minHeight: 46,
            minWidth: 44,
            justifyContent: "center",
            borderRadius: 12,
            paddingHorizontal: 8,
            marginVertical: compact ? 0 : 3,
          },
        ]}
      >
        {compact ? <Ionicons name="cube-outline" size={21} color={blue} /> : <>
        <Text
          numberOfLines={2}
          style={{ flex: 1, fontSize: 14, fontWeight: "600", color: blue }}
        >
          {name ?? "Browse exercise guides"}
        </Text>
        <Text style={{ color: blue, fontWeight: "700" }}>
          {name ? "3D guide" : "View"} {"\u203a"}
        </Text>
        </>}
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
            {selected === "model" ? model && (
              <ScrollView contentContainerStyle={{ gap: 12 }}>
                <Text style={s.title}>{catalog[model].name}</Text>
                <Text style={s.sub}>{availability(model)}</Text>
                <Motion key={model} id={model} />
                <Text style={s.text}>{catalog[model].movement}</Text>
              </ScrollView>
            ) : selected === "library" ? (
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

const previewMachines = [
  {
    id: "M970",
    name: "Chest press",
    pattern: /\b(?:chest presses|chest press|m970)\b/i,
    cue: "Look for handles beside your chest. Both arms swing forward from the seat.",
  },
  {
    id: "M913",
    name: "Pec deck",
    pattern: /\b(?:pec deck|pectoral machine|butterfly machine|machine (?:chest )?fly|m913)\b/i,
    cue: "Two upright forearm pads swing in from the sides and meet in front of your chest.",
  },
  {
    id: "M992",
    name: "Arm curl",
    pattern: /\b(?:machine biceps? curl|arm curl|m992)\b/i,
    cue: catalog.M992.movement,
  },
  {
    id: "M969",
    name: "Shoulder press",
    pattern: /\b(?:shoulder presses|shoulder press|m969)\b/i,
    cue: "The handles sit just above the shoulders and travel overhead.",
  },
] as const;

// A mention is a reference, never confirmation of gym inventory.
export function MachinePreviews({ text }: { text: string }) {
  const [selected, select] = useState<(typeof previewMachines)[number]>();
  const normalized = text
    .replace(/[-_\s]+/g, " ")
    .replace(/\b(?:dumbbell|barbell|cable|smith machine|plate loaded|incline|decline) (?:seated )?(?:chest|shoulder) press(?:es)?\b/gi, "")
    .replace(/\breverse pec deck\b/gi, "");
  const matches = previewMachines.filter(({ pattern }) => pattern.test(normalized));
  if (!matches.length) return null;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={matches.length === 1 ? "Preview " + matches[0].name : "Compare " + matches.length + " machines"}
        onPress={() => select(matches[0])}
        style={[s.row, { minHeight: 44, gap: 6, alignSelf: "flex-start" }]}
      >
        <Ionicons name="cube-outline" size={18} color={blue} />
        <Text style={{ fontWeight: "600", color: blue }}>
          {matches.length === 1 ? matches[0].name + " guide" : "Compare " + matches.length + " machines"}
        </Text>
      </Pressable>
      {selected && (
        <Modal visible animationType="slide" onRequestClose={() => select(undefined)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: "white", paddingHorizontal: 16 }}>
            <View style={[s.row, { justifyContent: "space-between", paddingVertical: 8 }]}>
              <Text style={[s.sub, { flex: 1 }]}>Selection · {selected.id}</Text>
              <Button label="Close preview" onPress={() => select(undefined)} />
            </View>
            <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
              <Text style={s.title}>{selected.name}</Text>
              <Text style={s.text}>{selected.cue}</Text>
              <Motion key={selected.id} id={selected.id} guided />
              <Text style={s.sub}>Example machine. Your gym may have a different model.</Text>
              {matches.length > 1 && matches.map((item) =>
                item !== selected && (
                  <Button key={item.id} label={"View " + item.name} onPress={() => select(item)} />
                )
              )}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}
