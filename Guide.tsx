import { cardImages } from "./cardImages.ts";
import { machines, machineResults, mentionedMachines } from "./equipment.ts";
import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import { Alert, Image, Linking, ScrollView, Text, View } from "react-native";
import {
  Group,
  Segments,
  PageModal,
  Button,
  Field,
  Pressable,
  s,
  blue,
  ice,
  color,
  size,
  space,
  radius,
} from "./ui";
import {
  alternatives,
  brochure,
  catalog,
  groups,
  models,
  availability,
  workoutModels,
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
export function SelectionLibrary({
  swap,
  choose,
}: {
  swap?: Swap;
  choose?: (label: string) => void;
}) {
  const [first, stage] = useState<(typeof machines)[number]>();
  const [visible, show] = useState(false);
  const [selected, select] = useState<Model | GuideId>();
  const [gymOnly, filterGym] = useState(false);
  const [query, search] = useState("");
  const source =
    swap &&
    (workoutModel(swap.label) ??
      modelFor(identifyGuide(swap.label) ?? "") ??
      modelFromLabel(swap.label));
  const pick = source && alternatives[source]?.[0];
  const results = visible
    ? machineResults(query, gymOnly, swap?.label).filter(
        (item) => item !== first,
      )
    : [];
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
    const label = (item: typeof entry) =>
      item.guide ? item.name : machineLabel(item.model!);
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
        row={!swap}
        icon="cube-outline"
        label={
          swap
            ? swap.label.trim()
              ? swap.remaining
                ? "Swap remaining sets"
                : "Swap exercise"
              : "Choose a machine"
            : choose
              ? "Find another exercise"
              : "Technogym 3D catalog"
        }
        onPress={() => {
          select(pick);
          show(true);
        }}
      />
      {visible && (
        <PageModal inset close={() => (selected ? select(undefined) : close())}>
          <View style={s.toolbar}>
            {selected ? (
              <Button
                label={swap ? "Other machines" : "Catalog"}
                onPress={() => select(undefined)}
              />
            ) : (
              <Text accessibilityRole="header" style={s.h}>
                {swap ? "Choose a machine" : "3D catalog"}
              </Text>
            )}
            <Button tone="plain" label="Close" onPress={close} />
          </View>
          {selected && entry ? (
            <ScrollView
              key={selected}
              contentContainerStyle={{ gap: 14, paddingBottom: space.lg }}
            >
              <Text style={s.sub}>
                {selected === pick && "Recommended · "}
                {model ? availability(model) : "Power House"}
                {entry.code ? " \u00b7 " + entry.code : ""}
              </Text>
              <Text accessibilityRole="header" style={s.title}>
                {entry.name}
              </Text>
              {!!entry.setup && entry.name !== entry.setup && (
                <Text style={s.sub}>{entry.setup}</Text>
              )}
              <Motion key={selected} id={selected} />
              <Text style={s.text}>{entry.movement}</Text>
              {choose && (
                <Button
                  label="Mention in chat"
                  tone="primary"
                  onPress={() => {
                    close();
                    choose(model ? machineLabel(model) : entry.name);
                  }}
                />
              )}
              {entry.guide && <LoadHint id={entry.guide} />}
              {swap &&
                selected === "M970" &&
                (source === "P914" || source === "P924") && (
                  <Text style={s.text}>
                    This keeps the horizontal press while the machine guides the
                    handles. No dumbbells or barbell needed.
                  </Text>
                )}
              {swap && (
                <>
                  <Text style={s.sub}>
                    {entry.guide
                      ? "On your Power House list."
                      : "Check that your gym has this model."}{" "}
                    {first && swap.splitSets
                      ? Math.ceil(swap.splitSets / 2) +
                        " sets of " +
                        first.name +
                        " + " +
                        Math.floor(swap.splitSets / 2) +
                        " sets of " +
                        entry.name +
                        "."
                      : "Remaining sets, reps and rest stay the same."}{" "}
                    Weight and notes reset.
                  </Text>
                  <Button
                    tone="primary"
                    label={
                      first
                        ? "Use both exercises"
                        : "Use " + (model ? catalog[model].name : entry.name)
                    }
                    onPress={apply}
                  />
                  {!!swap.splitSets && !first && (
                    <Button
                      label="Split sets with another exercise"
                      onPress={() => {
                        stage(entry);
                        search("");
                        select(undefined);
                      }}
                    />
                  )}
                </>
              )}
              {!swap &&
                model &&
                alternatives[model]?.map((code, index) => (
                  <Button
                    key={code}
                    label={(index ? "Also try " : "Try ") + machineLabel(code)}
                    onPress={() => preview(code)}
                  />
                ))}
              {results.length > 1 && (
                <View style={s.toolbar}>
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
              contentContainerStyle={s.stack}
            >
              <Segments
                options={["All machines", "Power House"]}
                index={gymOnly ? 1 : 0}
                select={(i) => filterGym(i === 1)}
              />
              {first && (
                <Button
                  label="Cancel split"
                  onPress={() => {
                    select(first.id);
                    stage(undefined);
                  }}
                />
              )}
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
                    <Text style={[s.h, { marginVertical: space.sm }]}>
                      {group}
                    </Text>
                    <MachineGrid
                      items={items}
                      choose={(item) => select(item.id)}
                    />
                  </View>
                ) : null;
              })}
            </ScrollView>
          )}
        </PageModal>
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
  const [selected, select] = useState<GuideId | "model" | "library" | null>(
    null,
  );
  if (!name && !browse) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name ? "How to: " + name : "Browse exercise guides"}
        onPress={() => select(model ? "model" : (match ?? "library"))}
        style={({ pressed }) => [
          s.row,
          {
            backgroundColor: pressed ? ice : color.surface,
            minHeight: 48,
            minWidth: 48,
            justifyContent: "center",
            borderRadius: radius.small,
            paddingHorizontal: space.sm,
            marginVertical: compact ? 0 : 3,
          },
        ]}
      >
        {compact ? (
          <Ionicons name="cube-outline" size={21} color={blue} />
        ) : (
          <>
            <Text
              numberOfLines={2}
              style={{
                flex: 1,
                fontSize: size.label,
                fontWeight: "600",
                color: blue,
              }}
            >
              {name ?? "Browse exercise guides"}
            </Text>
            <Text style={{ color: blue, fontWeight: "700" }}>
              {name ? "3D guide" : "View"} {"\u203a"}
            </Text>
          </>
        )}
      </Pressable>
      {selected && (
        <PageModal inset close={() => select(null)}>
          <View style={s.toolbar}>
            <Button
              label="All guides"
              disabled={selected === "library"}
              onPress={() => select("library")}
            />
            <Button tone="plain" label="Close" onPress={() => select(null)} />
          </View>
          {selected === "model" ? (
            model && (
              <ScrollView contentContainerStyle={{ gap: space.md }}>
                <Text accessibilityRole="header" style={s.title}>
                  {catalog[model].name}
                </Text>
                <Text style={s.sub}>{availability(model)}</Text>
                <Motion key={model} id={model} />
                <Text style={s.text}>{catalog[model].movement}</Text>
              </ScrollView>
            )
          ) : selected === "library" ? (
            <ScrollView contentContainerStyle={s.stack}>
              <Group rows title="Exercise guides">
                <SelectionLibrary />
                {guideIds.map((k) => (
                  <Button
                    row
                    key={k}
                    label={guides[k][0]}
                    onPress={() => select(k)}
                  />
                ))}
              </Group>
            </ScrollView>
          ) : (
            <Detail id={selected} />
          )}
        </PageModal>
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
    <ScrollView contentContainerStyle={s.stack}>
      <Text accessibilityRole="header" style={s.title}>
        {title}
      </Text>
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

const previewNames: Partial<Record<Model, string>> = {
  M913: "Pec deck",
  M970: "Chest press",
  M969: "Shoulder press",
  M992: "Arm curl",
};
type Machine = (typeof machines)[number];
const previewName = (item: Machine) =>
  (item.model && previewNames[item.model]) || item.name;

// A mention is a reference. Only mount a 3D scene while the user is viewing it.
export function MachinePreviews({
  text,
  choose,
  add,
  browse,
}: {
  text: string;
  choose: (label: string) => void;
  add?: (label: string) => void;
  browse?: boolean;
}) {
  const [selected, select] = useState<Machine>();
  const matches = React.useMemo(() => mentionedMachines(text), [text]);
  const label = (item: Machine) =>
    item.model ? machineLabel(item.model) : item.name;
  if (!matches.length)
    return browse ? <SelectionLibrary choose={choose} /> : null;
  const title =
    matches.length === 1
      ? "Preview " + previewName(matches[0])
      : "Compare " + matches.length + " machines";
  return (
    <View style={{ marginTop: space.xs, gap: space.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={() => select(matches[0])}
        style={[s.row, { minHeight: 48, gap: 6, alignSelf: "flex-start" }]}
      >
        <Ionicons name="cube-outline" size={18} color={blue} />
        <Text style={[s.label, { flexShrink: 1 }]}>{title}</Text>
      </Pressable>
      {matches.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          accessibilityLabel={"See " + label(item)}
          accessibilityHint="Open the 3D exercise guide"
          onPress={() => select(item)}
          style={({ pressed }) => [
            s.row,
            {
              backgroundColor: pressed ? ice : color.surface,
              borderRadius: radius.medium,
              padding: space.sm,
            },
          ]}
        >
          <Image
            source={cardImages[item.id]}
            resizeMode="contain"
            style={{
              width: 96,
              aspectRatio: 480 / 380,
              borderRadius: radius.small,
              backgroundColor: color.stage,
            }}
          />
          <View style={{ flex: 1 }}>
            <Text style={s.item}>{previewName(item)}</Text>
            <Text style={s.sub}>
              {item.code && !item.id.startsWith("Pure")
                ? item.code + " · "
                : ""}
              3D demo
            </Text>
          </View>
          <Ionicons name="play-circle" size={28} color={blue} />
        </Pressable>
      ))}
      <SelectionLibrary choose={choose} />
      {selected && (
        <PageModal inset close={() => select(undefined)}>
          <View style={s.toolbar}>
            <Text style={[s.sub, { flex: 1 }]}>
              {selected.model ? availability(selected.model) : "Power House"}
            </Text>
            <Button
              tone="plain"
              label="Close preview"
              onPress={() => select(undefined)}
            />
          </View>
          <ScrollView key={selected.id} contentContainerStyle={s.stack}>
            <Text accessibilityRole="header" style={s.title}>
              {label(selected)}
            </Text>
            <Text style={s.text}>{selected.movement}</Text>
            <Motion key={selected.id} id={selected.id} />
            {add &&
              selected.id !== "walk" &&
              (!selected.model || workoutModels.includes(selected.model)) && (
                <Button
                  label="Add to workout"
                  tone="primary"
                  onPress={() => {
                    select(undefined);
                    add(label(selected));
                  }}
                />
              )}
            <Button
              label="Mention in chat"
              onPress={() => {
                select(undefined);
                choose(label(selected));
              }}
            />
            {matches
              .filter((item) => item !== selected)
              .map((item) => (
                <Button
                  key={item.id}
                  label={"View " + previewName(item)}
                  onPress={() => select(item)}
                />
              ))}
          </ScrollView>
        </PageModal>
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
        rowGap: space.md,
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
            borderRadius: radius.medium,
            overflow: "hidden",
            backgroundColor: pressed ? ice : color.surface,
          })}
        >
          <View
            style={{
              width: "100%",
              aspectRatio: 480 / 380,
              backgroundColor: color.stage,
            }}
          >
            <Image
              source={cardImages[item.id]}
              resizeMode="contain"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
              }}
            />
          </View>
          <View style={{ padding: 10, gap: space.xs }}>
            <Text
              style={{
                fontWeight: "700",
                fontSize: size.secondary,
                color: color.ink,
              }}
            >
              {item.name}
            </Text>
            <Text
              style={{ fontSize: size.caption, fontWeight: "600", color: blue }}
            >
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
