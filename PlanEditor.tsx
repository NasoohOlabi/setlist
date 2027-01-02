import { gymExercises, matchesMachine } from "./equipment.ts";
import React, { useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { randomUUID } from "expo-crypto";
import {
  Segments,
  PageModal,
  Group,
  Button,
  Field,
  Pressable,
  s,
  blue,
  color,
  IconButton,
  Input,
  ReorderList,
  radius,
  target,
  size,
  space,
} from "./ui";
import { guides, identifyGuide } from "./guides.ts";
import { availability, machineLabel, rotation } from "./catalog.ts";
import { ExerciseGuide, SelectionLibrary } from "./Guide";
import { maxSets, parseWeight, type Plan, type Session } from "./training";

type Step = Plan["steps"][number];
export function ExerciseForm({
  step,
  initialLabel,
  save,
  cancel,
  completed,
}: {
  step?: Step;
  initialLabel?: string;
  save: (step: Step) => void;
  cancel: () => void;
  completed: number;
}) {
  const [label, name] = useState(step?.label ?? initialLabel ?? "");
  const [timer, time] = useState(step?.kind === "timer");
  const [seconds, duration] = useState(String(timer ? step?.target : 300));
  const [sets, total] = useState(
    String(step?.kind === "sets" ? step.target : step ? 1 : 3),
  );
  const [reps, count] = useState(
    String(
      step?.kind === "counter"
        ? (step.target ?? "")
        : (step?.repsPerSet ?? (step ? "" : 10)),
    ),
  );
  const [weight, load] = useState(String(step?.kg ?? ""));
  const [rest, pause] = useState(String(step?.restSeconds ?? 60));
  const [assisted, assist] = useState(
    step?.assisted ??
      (label.includes("M987") || identifyGuide(label) === "pullup"),
  );
  const [details, note] = useState(step?.details ?? "");
  const kg = parseWeight(weight);
  const valid = (v: string, min: number, max: number) =>
    /^\d+$/.test(v) && +v >= min && +v <= max;
  const ready =
    label.trim() &&
    label.trim().length <= 64 &&
    details.length <= 240 &&
    (timer
      ? valid(seconds, 1, 3600)
      : valid(sets, completed + 1, maxSets) &&
        (!reps || valid(reps, 1, 9999)) &&
        valid(rest, 0, 900) &&
        !Number.isNaN(kg));
  function submit() {
    const base = {
      id: step?.id ?? randomUUID(),
      label: label.trim(),
      details,
      guideId: label === step?.label ? step.guideId : undefined,
    };
    save(
      timer
        ? {
            ...base,
            kind: "timer",
            target: +seconds,
            intervals: step?.intervals,
          }
        : {
            ...base,
            kind: "sets",
            target: +sets,
            repsPerSet: reps ? +reps : undefined,
            kg: kg ?? undefined,
            restSeconds: +rest,
            assisted,
          },
    );
  }
  const suggestions =
    !initialLabel && !completed && !step?.intervals
      ? gymExercises.filter((item) => matchesMachine(item, label))
      : [];
  return (
    <>
      <Group title={step ? "Edit exercise" : "Add exercise"}>
        {completed ? (
          <Text style={s.text}>
            {label} · {completed} sets logged
          </Text>
        ) : (
          <>
            <Field
              label="Exercise name"
              value={label}
              set={(v) => {
                if (
                  identifyGuide(v) !== identifyGuide(label) &&
                  [identifyGuide(v), identifyGuide(label)].includes(
                    "rotaryPress",
                  )
                )
                  load("");
                name(v);
                assist(identifyGuide(v) === "pullup");
              }}
            />
            {!initialLabel && !timer && !step?.intervals && (
              <SelectionLibrary
                swap={{
                  label,
                  onPick: (next) => {
                    name(next);
                    assist(next.includes("M987"));
                    load("");
                    note("");
                  },
                }}
              />
            )}
            {suggestions.length > 0 && (
              <View style={{ gap: space.xs }}>
                <Text style={[s.meta, { fontWeight: "600" }]}>
                  Quick pick 3D exercise
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: space.xs }}
                >
                  {suggestions.map(({ guide: id, code }) => (
                    <Button
                      key={id}
                      compact
                      icon="cube-outline"
                      label={
                        code?.startsWith("MG")
                          ? guides[id][0] + " (" + code + ")"
                          : guides[id][0]
                      }
                      onPress={() => {
                        if (
                          identifyGuide(label) !== id &&
                          (id === "rotaryPress" ||
                            identifyGuide(label) === "rotaryPress")
                        )
                          load("");
                        name(guides[id][0]);
                        assist(id === "pullup");
                        time(id === "walk");
                      }}
                    />
                  ))}
                </ScrollView>
              </View>
            )}
            {!step?.intervals && (
              <Segments
                options={["Strength", "Timer"]}
                index={timer ? 1 : 0}
                select={(i) => time(i === 1)}
              />
            )}
          </>
        )}
        {timer ? (
          step?.intervals ? (
            <Text style={s.sub}>{seconds}s · Interval schedule preserved</Text>
          ) : (
            <Field
              label="Duration (1–3600 seconds)"
              numeric
              value={seconds}
              set={duration}
            />
          )
        ) : (
          <>
            <View style={s.row}>
              <Field
                label={"Sets (" + (completed + 1) + "–" + maxSets + ")"}
                numeric
                value={sets}
                set={total}
              />
              <Field label="Reps per set" numeric value={reps} set={count} />
            </View>
            <View style={s.row}>
              <Field
                label={assisted ? "Assistance (kg)" : "Weight (kg)"}
                numeric
                value={weight}
                set={load}
              />
              <Field
                label="Rest (0–900 sec)"
                numeric
                value={rest}
                set={pause}
              />
            </View>
            {!completed && (
              <Segments
                options={["Weight", "Assistance"]}
                index={assisted ? 1 : 0}
                select={(i) => {
                  const nextAssisted = i === 1;
                  if (nextAssisted === assisted) return;
                  assist(nextAssisted);
                  if (
                    identifyGuide(label) === "pullup" ||
                    identifyGuide(label) === "freePull"
                  )
                    name(nextAssisted ? "Assisted pull-up" : "Pull-up");
                }}
              />
            )}
            <Text style={s.meta}>
              Leave reps blank for a set to failure. Weight is optional.
            </Text>
          </>
        )}
        <Field label="Notes" value={details} set={note} />
      </Group>
      <View style={s.row}>
        <Button fill label="Cancel" onPress={cancel} />
        <Button
          fill
          tone="primary"
          label="Save exercise"
          disabled={!ready}
          onPress={submit}
        />
      </View>
    </>
  );
}

function prescription(step: Step) {
  if (step.kind === "timer") {
    const seconds = step.target;
    if (!seconds) return "Timer";
    return seconds % 60 === 0 ? seconds / 60 + " min" : seconds + " sec";
  }
  const sets = step.kind === "sets" ? step.target : 1;
  const reps = step.kind === "sets" ? step.repsPerSet : step.target;
  const load =
    step.kg == null
      ? ""
      : " · " + step.kg + " kg" + (step.assisted ? " assistance" : "");
  return sets + " × " + (reps ?? "to failure") + load;
}

function ExerciseRow({
  step: a,
  session,
  stacked,
  edit,
  remove,
}: {
  step: Step;
  session?: Session;
  stacked: boolean;
  edit: () => void;
  remove: () => void;
}) {
  const done = session?.done.includes(a.id!);
  const current = session?.current === a.id;
  const locked =
    done ||
    !!session?.pace?.[a.id!]?.started ||
    !!session?.pace?.[a.id!]?.parts?.length ||
    (current && !!session?.timer);
  const completed = session?.sets[a.id!]?.length;
  const status = session?.skipped?.includes(a.id!)
    ? "Skipped"
    : done
      ? "Finished"
      : current
        ? "Current"
        : "";
  const model = a.label.match(/\s+\(([MP]\d{3})\)$/);
  const actions = (
    <View
      style={[s.row, { gap: 0, alignSelf: stacked ? "flex-end" : "center" }]}
    >
      {a.kind === "sets" && <ExerciseGuide {...a} compact />}
      {!locked && (
        <IconButton
          icon="pencil-outline"
          tone="muted"
          accessibilityLabel={"Edit " + a.label}
          onPress={edit}
        />
      )}
      {!locked && !completed && (
        <IconButton
          icon="trash-outline"
          tone="danger"
          accessibilityLabel={"Remove " + a.label}
          onPress={remove}
        />
      )}
    </View>
  );
  const details = (
    <View
      style={{
        flex: stacked ? undefined : 1,
        paddingTop: space.sm,
        paddingBottom: stacked ? 0 : space.sm,
        paddingRight: space.xs,
      }}
    >
      <Text style={[s.item, { fontSize: size.body }]}>
        {model ? a.label.slice(0, model.index) : a.label}
      </Text>
      <Text style={[s.meta, { fontSize: size.caption }]}>
        {prescription(a)}
        {model && " · " + model[1]}
      </Text>
      {!!status && <Text style={s.label}>{status}</Text>}
      {locked && !done && (
        <Text style={s.meta}>Finish the set or timer before editing.</Text>
      )}
    </View>
  );

  return (
    <View style={[stacked ? undefined : s.row, { flex: 1, gap: 0 }]}>
      {details}
      {actions}
    </View>
  );
}

export function PlanEditor({
  plan,
  session,
  close,
  save,
}: {
  plan: Plan;
  session?: Session;
  close: () => void;
  save: (p: Plan) => void;
}) {
  const [templates, showTemplates] = useState(false);
  const [draft, set] = useState(plan);
  const [editing, edit] = useState<number | null>(plan.steps.length ? null : 0);
  const steps = draft.steps;
  const step = editing === null ? undefined : steps[editing];
  const { width, fontScale } = useWindowDimensions();
  // Two page margins, grip and three actions. Wrap the controls before
  // a scaled exercise title is squeezed below seven ems.
  const textWidth = width - 2 * space.page - 4 * target - space.sm;
  const stacked = textWidth < 7 * size.body * fontScale;
  const [removed, remember] = useState<{ item: Step; index: number }>();
  const totalSets = steps.reduce(
    (sum, item) => sum + (item.kind === "sets" ? (item.target ?? 0) : 0),
    0,
  );
  function move(i: number, to: number) {
    const next = steps.slice();
    next.splice(to, 0, ...next.splice(i, 1));
    set({ ...draft, steps: next });
  }
  function back() {
    if (templates) showTemplates(false);
    else if (editing === null) close();
    else edit(null);
  }
  if (editing === null && !templates) {
    return (
      <PageModal keyboard close={close}>
        <View style={{ flex: 1, paddingHorizontal: space.page }}>
          <View style={s.toolbar}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={s.h}>
                {session ? "Edit current workout" : "Workout preview"}
              </Text>
              <Text style={s.meta}>
                {steps.length}{" "}
                {steps.length === 1 ? "exercise" : "exercises"}
                {totalSets > 0
                  ? " · " + totalSets + (totalSets === 1 ? " set" : " sets")
                  : ""}
              </Text>
            </View>
            <IconButton
              icon="close"
              tone="muted"
              accessibilityLabel="Cancel"
              onPress={close}
            />
          </View>
          <Input
            accessibilityLabel="Workout name"
            placeholder="Workout name"
            value={draft.title}
            returnKeyType="done"
            onChangeText={(title) => set({ ...draft, title })}
            style={{
              borderColor: color.cardBorder,
              borderRadius: radius.medium,
              marginBottom: space.sm,
            }}
          />
          <ReorderList
            move={move}
            rows={steps.map((a, i) => {
              return {
                key: a.id ?? String(i),
                label: a.label,
                content: (
                  <ExerciseRow
                    step={a}
                    session={session}
                    stacked={stacked}
                    edit={() => edit(i)}
                    remove={() => {
                      remember({ item: a, index: i });
                      set({ ...draft, steps: steps.filter((_, n) => n !== i) });
                    }}
                  />
                ),
              };
            })}
            footer={
              <View style={[s.row, { padding: space.xs, gap: space.xs }]}>
                {!session && !steps.length && (
                  <Button
                    fill
                    compact
                    tone="soft"
                    label="Power House workouts"
                    onPress={() => showTemplates(true)}
                  />
                )}
                {steps.length < 12 && (
                  <Button
                    fill
                    compact
                    tone="plain"
                    icon="add"
                    label="Add exercise"
                    onPress={() => edit(steps.length)}
                  />
                )}
              </View>
            }
          />
          {removed && (
            <View style={s.row} accessibilityLiveRegion="polite">
              <Text numberOfLines={1} style={[s.sub, { flex: 1 }]}>
                Removed {removed.item.label}
              </Text>
              <Button
                compact
                tone="plain"
                label="Undo"
                onPress={() => {
                  const restored = steps.slice();
                  restored.splice(removed.index, 0, removed.item);
                  set({ ...draft, steps: restored });
                  remember(undefined);
                }}
              />
            </View>
          )}
          <View style={{ paddingVertical: space.sm }}>
            <Button
              label={session ? "Save changes" : "Start workout"}
              tone="primary"
              disabled={
                !steps.length ||
                !draft.title.trim() ||
                draft.title.trim().length > 80
              }
              onPress={() => save({ ...draft, title: draft.title.trim() })}
            />
          </View>
        </View>
      </PageModal>
    );
  }
  return (
    <PageModal keyboard close={back}>
      <ScrollView
        key={editing ?? "list"}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.page, { paddingTop: space.sm }]}
      >
        {!session && !steps.length && (
          <>
            <Button
              label={
                templates ? "Back to custom workout" : "Power House workouts"
              }
              onPress={() => showTemplates(!templates)}
            />
            {templates && (
              <>
                <Text accessibilityRole="header" style={s.h}>
                  Power House rotation
                </Text>
                <Text style={s.sub}>
                  Pick a workout to preview and edit. Each starts with two sets
                  per exercise. Check unfamiliar machines or swap them during
                  the workout.
                </Text>
                {rotation.map(({ title, machines }) => (
                  <Pressable
                    key={title}
                    accessibilityRole="button"
                    accessibilityLabel={title}
                    style={s.block}
                    onPress={() => {
                      set({
                        ...draft,
                        title,
                        steps: machines.map((model) => ({
                          id: randomUUID(),
                          kind: "sets",
                          label: machineLabel(model),
                          target: 2,
                          repsPerSet: 10,
                          restSeconds: 90,
                          assisted: model === "M987",
                          details:
                            availability(model) === "Not sure"
                              ? "Check availability or swap before starting."
                              : "",
                        })),
                      });
                      showTemplates(false);
                      remember(undefined);
                      edit(null);
                    }}
                  >
                    <Text style={[s.text, { color: blue, fontWeight: "700" }]}>
                      {title}
                    </Text>
                    <Text style={s.meta}>
                      {machines.map(machineLabel).join(" \u00b7 ")}
                    </Text>
                  </Pressable>
                ))}
              </>
            )}
          </>
        )}
        {!templates && editing !== null && (
          <ExerciseForm
            step={step}
            completed={session?.sets[step?.id ?? ""]?.length ?? 0}
            cancel={back}
            save={(item) => {
              const next = steps.slice();
              if (!step) remember(undefined);
              next[editing] = item;
              set({ ...draft, steps: next });
              edit(null);
            }}
          />
        )}
      </ScrollView>
    </PageModal>
  );
}
