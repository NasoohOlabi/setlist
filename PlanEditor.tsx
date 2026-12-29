import { gymExercises, matchesMachine } from "./equipment.ts";
import React, { useState } from "react";
import { ScrollView, Text, View } from "react-native";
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
  ice,
  size,
  space,
} from "./ui";
import { guides, guideIds, identifyGuide } from "./guides.ts";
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
              <Button
                label={assisted ? "Switch to weight" : "Switch to assistance"}
                onPress={() => {
                  assist(!assisted);
                  if (
                    identifyGuide(label) === "pullup" ||
                    identifyGuide(label) === "freePull"
                  )
                    name(assisted ? "Pull-up" : "Assisted pull-up");
                }}
              />
            )}
            <Text style={s.sub}>
              Leave reps blank for a set to failure. Weight is optional.
            </Text>
          </>
        )}
        <Field label="Notes" value={details} set={note} />
      </Group>
      <Button
        tone="primary"
        label="Save exercise"
        disabled={!ready}
        onPress={submit}
      />
      <Button label="Cancel" onPress={cancel} />
      {!initialLabel && !completed && !step?.intervals && (
        <>
          <Group rows title="Choose a 3D exercise">
            {gymExercises
              .filter((item) => matchesMachine(item, label))
              .map(({ guide: id, code }) => (
                <Button
                  row
                  icon="cube-outline"
                  key={id}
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
          </Group>
        </>
      )}
    </>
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
  function move(i: number, by: number) {
    const next = steps.slice();
    next.splice(i + by, 0, ...next.splice(i, 1));
    set({ ...draft, steps: next });
  }
  const back = () => (editing === null ? close() : edit(null));
  return (
    <PageModal keyboard close={back}>
      <ScrollView
        key={editing ?? "list"}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.page, { paddingTop: space.page }]}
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
                      edit(null);
                    }}
                  >
                    <Text style={[s.text, { color: blue, fontWeight: "700" }]}>
                      {title}
                    </Text>
                    <Text style={s.sub}>
                      {machines.map(machineLabel).join(" \u00b7 ")}
                    </Text>
                  </Pressable>
                ))}
              </>
            )}
          </>
        )}
        {templates ? null : editing !== null ? (
          <ExerciseForm
            step={step}
            completed={session?.sets[step?.id ?? ""]?.length ?? 0}
            cancel={back}
            save={(item) => {
              const next = steps.slice();
              next[editing] = item;
              set({ ...draft, steps: next });
              edit(null);
            }}
          />
        ) : (
          <>
            <Text accessibilityRole="header" style={s.h}>
              {session ? "Edit current workout" : "Workout preview"}
            </Text>
            <Field
              label="Workout name"
              value={draft.title}
              set={(title) => set({ ...draft, title })}
            />
            {steps.map((a, i) => {
              const done = session?.done.includes(a.id!);
              const current = session?.current === a.id;
              const locked =
                done ||
                !!session?.pace?.[a.id!]?.started ||
                !!session?.pace?.[a.id!]?.parts?.length ||
                (current && !!session?.timer);
              const completed = session?.sets[a.id!]?.length;
              return (
                <View style={s.block} key={a.id}>
                  <Text style={[s.text, { fontWeight: "700" }]}>
                    {i + 1}. {a.label}
                    {session?.skipped?.includes(a.id!)
                      ? " · Skipped"
                      : done
                        ? " · Finished"
                        : current
                          ? " · Current"
                          : ""}
                  </Text>
                  <Text style={s.sub}>
                    {a.kind === "timer"
                      ? a.target + " sec"
                      : (a.kind === "sets" ? a.target : 1) +
                        " × " +
                        ((a.kind === "sets" ? a.repsPerSet : a.target) ??
                          "to failure") +
                        (a.kg != null
                          ? " · " +
                            a.kg +
                            " kg" +
                            (a.assisted ? " assistance" : "")
                          : "")}
                  </Text>
                  {a.kind === "sets" && <ExerciseGuide {...a} />}
                  <View style={[s.row, { gap: 6, flexWrap: "wrap" }]}>
                    {[-1, 1].map((by) => (
                      <Pressable
                        key={by}
                        accessibilityRole="button"
                        accessibilityLabel={
                          "Move " + a.label + (by < 0 ? " up" : " down")
                        }
                        disabled={!steps[i + by]}
                        onPress={() => move(i, by)}
                        style={[
                          s.icon,
                          {
                            backgroundColor: ice,
                            opacity: steps[i + by] ? 1 : 0.32,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: size.section, color: blue }}>
                          {by < 0 ? "↑" : "↓"}
                        </Text>
                      </Pressable>
                    ))}
                    {!locked && <Button label="Edit" onPress={() => edit(i)} />}
                    {!locked && !completed && (
                      <Button
                        label="Remove"
                        tone="danger"
                        onPress={() =>
                          set({
                            ...draft,
                            steps: steps.filter((b) => b !== a),
                          })
                        }
                      />
                    )}
                  </View>
                  {locked && !done && (
                    <Text style={s.sub}>
                      Finish the set or timer before editing.
                    </Text>
                  )}
                </View>
              );
            })}
            <Button
              label="Add exercise"
              disabled={steps.length >= 12}
              onPress={() => edit(steps.length)}
            />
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
            <Button label="Cancel" onPress={close} />
          </>
        )}
      </ScrollView>
    </PageModal>
  );
}
