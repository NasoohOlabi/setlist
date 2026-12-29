import { cardImages } from "./cardImages.ts";
import { machines, machineResults, gymExercises } from "./equipment.ts";
import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import {
  Alert, Image,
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
  const [first, stage] = useState<(typeof machines)[number]>();
  const [visible, show] = useState(false);
  const [selected, select] = useState<Model | GuideId>();
  const [gymOnly, filterGym] = useState(false);
  const [query, search] = useState("");
  const source =
    swap &&
    (workoutModel(swap.label) ?? modelFor(identifyGuide(swap.label) ?? "") ?? modelFromLabel(swap.label));
  const pick = source && alternatives[source]?.[0];
  const results = machineResults(query, gymOnly, swap?.label).filter(item => item !== first);
  const entry = machines.find((item) => item.id === selected);
  const model = entry?.model;
  const close = () => {
    filterGym(false);
    stage(undefined);
    show(false);
    select(undefined);
    search("");
  };
  const preview = (code: Model) => {
    filterGym(false);
    search("");
    select(code);
  };
  const apply = () => {
    if (!entry || !swap) return;
    const label = (item: typeof entry) => item.guide ? item.name : machineLabel(item.model!);
    swap.onPick(label(first ?? entry), first ? label(entry) : undefined);
    close();
  };
  const position = results.findIndex((item) => item.id === selected);
  const step = (direction: number) => {
    if (selected)
      select(
        results[(position + direction + results.length) % results.length].id,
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
                  {swap ? "Choose a machine" : "3D catalog"}
                </Text>
              )}
              <Button label="Close" onPress={close} />
            </View>
            {selected && entry ? (
              <ScrollView
                key={selected}
                contentContainerStyle={{ gap: 14, paddingBottom: 24 }}
              >
                <Text style={s.sub}>
                  {selected === pick && "Recommended · "}
                  {model ? availability(model) : "Power House"}
                  {entry.code ? " \u00b7 " + entry.code : ""}
                </Text>
                <Text style={s.title}>{entry.name}</Text>
                {!!entry.setup && entry.name !== entry.setup && (
                  <Text style={s.sub}>{entry.setup}</Text>
                )}
                <Motion key={selected} id={selected} />
                <Text style={s.text}>{entry.movement}</Text>
                {entry.guide && <LoadHint id={entry.guide} />}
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
                      {entry.guide
                        ? "On your Power House list."
                        : "Check that your gym has this model."}{" "}
                      {first && swap.splitSets ? Math.ceil(swap.splitSets/2) + " sets of " + first.name + " + " + Math.floor(swap.splitSets/2) + " sets of " + entry.name + "." : "Remaining sets, reps and rest stay the same."} Weight and notes reset.
                    </Text>
                    <Button
                      tone="primary"
                      label={first ? "Use both exercises" : "Use " + (model ? catalog[model].name : entry.name)}
                      onPress={apply}
                    />
                    {!!swap.splitSets && !first && <Button label="Split sets with another exercise" onPress={() => {
                      stage(entry); search(""); select(undefined);
                    }} />}
                  </>
                )}
                {!swap &&
                  model &&
                  alternatives[model]?.map((code, index) => (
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
                      {position + 1} / {results.length}
                    </Text>
                    <Button label="Next" onPress={() => step(1)} />
                  </View>
                )}
                {model && !!catalog[model].page && (
                  <Button
                    label={"Brochure · PDF page " + catalog[model].page}
                    onPress={() =>
                      open(brochure + "#page=" + catalog[model].page)
                    }
                  />
                )}
              </ScrollView>
            ) : (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
              >
                <View style={[s.row, { gap: 8, flexWrap: "wrap" }]}>
                  <Button
                    label="All machines"
                    tone={gymOnly ? undefined : "primary"}
                    onPress={() => filterGym(false)}
                  />
                  <Button
                    label="Power House"
                    tone={gymOnly ? "primary" : undefined}
                    onPress={() => filterGym(true)}
                  />
                </View>
                {first && <Button label="Cancel split" onPress={() => { select(first.id); stage(undefined); }} />}
                <Field
                  label="Machine or model number"
                  value={query}
                  set={search}
                />
                <Text style={s.sub}>
                  {results.length
                    ? results.length +
                      (results.length === 1 ? " machine" : " machines")
                    : "No matching models"}
                </Text>
                {["Power House", ...groups].map((group) => {
                  const items = results.filter((item) =>
                    item.guide
                      ? group === "Power House"
                      : item.model && catalog[item.model].group === group,
                  );
                  return items.length ? (
                    <View key={group}>
                      <Text style={[s.h, { marginVertical: 8 }]}>{group}</Text>
                      <MachineGrid
                        items={items}
                        choose={(item) => select(item.id)}
                      />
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
    id: "M946",
    name: "Upper Back",
    pattern: /\b(?:upper back(?: machine| row)?|m946)\b/i,
    cue: guides.upperBack[2],
  },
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
              <Motion key={selected.id} id={selected.id} />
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

function LoadHint({ id }: { id: GuideId }) {
  return (
    <Text style={s.sub}>
      {id === "pureCalf"
        ? "Log the total kg of plates added across both sides. Exclude the carriage."
        : id === "rotaryPress"
          ? "Log added plates on both sides combined. Exclude the arm and keep horizontal press weights separate."
          : stackDiagrams.includes(id)
            ? "Set the load with the pin. Log the kg marked on the stack."
            : "Example equipment. Your machine may differ."}
    </Text>
  );
}

function MachineGrid<T extends (typeof machines)[number]>({
  items,
  choose,
}: {
  items: T[];
  choose: (item: T) => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        rowGap: 12,
      }}
    >
      {items.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          accessibilityLabel={"View " + (item.code ?? item.name)}
          accessibilityHint={item.name + ", open 3D demo"}
          onPress={() => choose(item)}
          style={({ pressed }) => ({
            width: "48.5%",
            borderRadius: 15,
            overflow: "hidden",
            backgroundColor: pressed ? ice : "#f1f4f8",
          })}
        >
          <View style={{ width: "100%", aspectRatio: 480 / 380, backgroundColor: "#18202a" }}>
            <Image
              source={cardImages[item.id]}
              resizeMode="contain"
              style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
            />
          </View>
          <View style={{ padding: 10, gap: 4 }}>
            <Text style={{ fontWeight: "700", fontSize: 15, color: "#142238" }}>
              {item.name}
            </Text>
            <Text style={{ fontSize: 12, fontWeight: "600", color: blue }}>
              {item.code ??
                (item.guide === "walk" ? "Cardio" : "Pure Strength")}
              {"  \u00b7  \u25b6 3D"}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}
