import { TrainPage, type TrainScroll } from "./TrainPage";
import { randomUUID } from "expo-crypto";
import { PlanEditor } from "./PlanEditor";
import { identifyGuide } from "./guides.ts";
import { SelectionLibrary } from "./Guide";
import { LoadControl } from "./LoadControl";
import { clock, partLabel, subscribeClock } from "./pace.ts";
import React, { useEffect, useState } from "react";
import { Text, View, Alert } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  IconButton,
  PageTitle,
  Group,
  Button,
  Input,
  Pressable,
  Tooltip,
  s,
  blue,
  muted,
  color,
  space,
  radius,
} from "./ui";
import { WidgetCard } from "./CoachChat";
import {
  maxSets,
  type Plan,
  type Session,
  type Entry,
  advance,
  completeSet,
  sessionEvent,
  parseWeight,
  summary,
  describe,
  timerLeft,
  widgetValue,
} from "./training";

export function Workout({
  scroll,
  p,
  v,
  change,
  coach,
  finish,
}: {
  scroll: TrainScroll;
  p: Plan;
  v: Session;
  change: (v: Session, p?: Plan) => void;
  coach: () => void;
  finish: (entries: Entry[]) => void;
}) {
  const [editing, edit] = useState(false);
  const i = p.steps.findIndex((a) => a.id === v.current),
    x = p.steps[i];
  const sets = v.sets[v.current] ?? [];
  const load = v.loads?.[v.current];
  const confirmWeight = (kg: number | null) =>
    change({ ...v, loads: { ...v.loads, [v.current]: kg } });
  const parts = v.pace?.[v.current]?.parts;
  const [count, setCount] = useState(
    parts?.length
      ? ""
      : String(x.kind === "sets" ? (x.repsPerSet ?? 0) : (x.target ?? 0)),
  );
  const [weightText, setWeightText] = useState<string>();
  const invalidWeight =
    weightText !== undefined && Number.isNaN(parseWeight(weightText));
  const [, tick] = useState(0);
  const left = v.rest ? timerLeft(v.rest) : 0;
  const ticking = left > 0 || (!!v.timer?.until && widgetValue(v.timer) > 0);
  useEffect(() => {
    if (!ticking) return;
    return subscribeClock(() => tick((n) => n + 1));
  }, [ticking]);
  const entries = summary(p, v);
  const patch = (updates: Partial<typeof x>) =>
    change(v, {
      ...p,
      steps: p.steps.map((a) => (a === x ? { ...a, ...updates } : a)),
    });
  const input = (
    title: string,
    value: number | undefined,
    apply: (n: number) => void,
  ) => (
    <View style={{ flexGrow: 1, flexBasis: 110, gap: space.xs }}>
      <Text style={{ color: color.surface, fontWeight: "700" }}>{title}</Text>
      <Input
        key={String(value)}
        accessibilityLabel={title}
        style={[
          { minHeight: 48, paddingVertical: space.sm, textAlign: "center" },
        ]}
        keyboardType="decimal-pad"
        defaultValue={value?.toString()}
        placeholder="—"
        onEndEditing={(e) => {
          const str = e.nativeEvent.text.trim().replace(",", ".");
          if (str && Number.isFinite(+str) && +str >= 0) apply(+str);
        }}
      />
    </View>
  );
  const settings = x.kind === "sets" && (
    <View style={[s.row, { flexWrap: "wrap", alignItems: "flex-end" }]}>
      {input("Rest (seconds)", x.restSeconds ?? 60, (t) =>
        patch({ restSeconds: Math.min(900, Math.round(t)) }),
      )}
      {input("Total sets", x.target!, (t) =>
        patch({
          target: Math.max(sets.length + 1, Math.min(100, Math.round(t))),
        }),
      )}
    </View>
  );
  if (v.review || v.done.includes(v.current))
    return (
      <TrainPage scroll={scroll}>
        <PageTitle>Review workout</PageTitle>
        <Group>
          <Text style={s.sub}>
            Only completed sets and timed exercises will be saved.
          </Text>
          {entries.map((a, j) => (
            <Text key={j} style={s.text}>
              {describe(a)}
            </Text>
          ))}
        </Group>
        <Button
          tone="primary"
          label="Save to log"
          disabled={!entries.length}
          onPress={() => finish(entries)}
        />
        {p.steps.some((a) => !v.done.includes(a.id!)) && (
          <Button
            label="Continue workout"
            onPress={() =>
              change({
                ...v,
                review: false,
                current: v.done.includes(v.current)
                  ? p.steps.find((a) => !v.done.includes(a.id!))!.id!
                  : v.current,
              })
            }
          />
        )}
        <Button
          tone="danger"
          label="Discard session"
          onPress={() =>
            Alert.alert(
              "Discard workout progress?",
              "The plan will remain in chat.",
              [
                { text: "Cancel" },
                { text: "Discard", onPress: () => finish([]) },
              ],
            )
          }
        />
      </TrainPage>
    );
  const n = Number(count);
  const machine =
    !left && x.kind !== "timer"
      ? identifyGuide(x.label, !!x.assisted, x.guideId)
      : undefined;
  const complete = () => change(completeSet(p, v, n));
  const other =
    (machine === "legCurl" || machine === "extension") &&
    !v.pace?.[v.current]?.started &&
    !parts?.length
      ? p.steps.find(
          (step) =>
            step.kind !== "timer" &&
            !v.done.includes(step.id!) &&
            identifyGuide(step.label, !!step.assisted, step.guideId) ===
              (machine === "extension" ? "legCurl" : "extension"),
        )
      : undefined;
  const disabled = !n || invalidWeight || (!!parts?.length && load == null);

  const skipLabel = sets.length ? "Skip remaining sets" : "Skip exercise";
  function confirmSkip() {
    const next = advance(p, v, sets.length > 0);
    const destination = next.review
      ? "Continue to workout review?"
      : "Continue to " +
        p.steps.find((step) => step.id === next.current)?.label +
        "?";
    Alert.alert(
      skipLabel,
      (sets.length ? "Your logged sets will stay in this workout. " : "") +
        destination,
      [
        { text: "Cancel", style: "cancel" },
        { text: skipLabel, onPress: () => change(next) },
      ],
    );
  }
  const actions = (
    <View style={[s.row, { gap: space.xs }]}>
      {(
        [
          ["Ask Coach", "chatbubbles-outline", coach],
          [skipLabel, "play-skip-forward", confirmSkip],
        ] as const
      ).map(([label, icon, onPress]) => (
        <Tooltip key={label} title={label}>
          <IconButton
            icon={icon}
            tone="live"
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={onPress}
          />
        </Tooltip>
      ))}
    </View>
  );
  const content = (
    <View style={[s.stack, { paddingTop: space.sm, gap: space.sm }]}>
      {editing && (
        <PlanEditor
          plan={p}
          session={v}
          close={() => edit(false)}
          save={(plan) => {
            const current = plan.steps.find((a) => a.id === v.current);
            const next =
              current ?? plan.steps.find((a) => !v.done.includes(a.id!));
            const session = current
              ? v
              : {
                  ...sessionEvent(v, { type: "leave" }),
                  current: next?.id ?? plan.steps[0].id!,
                  review: !next,
                };
            const loads = { ...session.loads };
            for (const step of plan.steps) {
              const old = p.steps.find((b) => b.id === step.id);
              if (
                old &&
                (old.label !== step.label ||
                  old.assisted !== step.assisted ||
                  old.kg !== step.kg)
              )
                delete loads[step.id!];
            }
            if (current) {
              if (
                current.repsPerSet !== x.repsPerSet ||
                current.kind !== x.kind
              )
                setCount(String(current.repsPerSet ?? ""));
              if (current.label !== x.label || loads[v.current] !== load)
                setWeightText(undefined);
            }
            change({ ...session, loads }, plan);
            edit(false);
          }}
        />
      )}
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: blue, fontWeight: "700" }}>
            Workout in progress
          </Text>
          <Text accessibilityRole="header" style={s.h}>
            {p.title}
          </Text>
        </View>
        <Button label="Edit workout" onPress={() => edit(true)} />
      </View>
      <View style={s.row}>
        <Text style={{ flex: 1, color: blue, fontWeight: "700" }}>
          Exercise {i + 1} of {p.steps.length}
        </Text>
        {other && (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              change({
                ...sessionEvent(v, { type: "leave" }),
                current: other.id!,
              })
            }
            style={{
              padding: 10,
              backgroundColor: color.liveControl,
              borderRadius: radius.pill,
            }}
          >
            <Text style={{ color: color.surface, fontWeight: "700" }}>
              {"\u21c4  "}
              {machine === "extension" ? "M990 Curl" : "M991 Extension"}
            </Text>
          </Pressable>
        )}
      </View>
      {x.kind === "sets" &&
        !v.pace?.[v.current]?.started &&
        !parts?.length &&
        (x.target ?? 0) > sets.length && (
          <SelectionLibrary
            swap={{
              label: x.label,
              remaining: sets.length > 0,
              splitSets:
                (x.target ?? 0) - sets.length >= 2
                  ? (x.target ?? 0) - sets.length
                  : undefined,
              onPick: (label, second) => {
                const remaining = x.target! - sets.length;
                const replacement = (
                  name: string,
                  target: number,
                  id: string,
                ) => ({
                  ...x,
                  id,
                  label: name,
                  target,
                  kg: undefined,
                  guideId: undefined,
                  assisted: name.includes("M987"),
                  details: "",
                });
                const first = replacement(
                  label,
                  second ? Math.ceil(remaining / 2) : remaining,
                  sets.length ? randomUUID() : v.current,
                );
                const steps = [...p.steps];
                steps.splice(
                  i,
                  1,
                  ...(sets.length ? [{ ...x, target: sets.length }] : []),
                  first,
                  ...(second
                    ? [
                        replacement(
                          second,
                          Math.floor(remaining / 2),
                          randomUUID(),
                        ),
                      ]
                    : []),
                );
                const loads = { ...v.loads };
                const pace = { ...v.pace };
                if (!sets.length) {
                  delete loads[v.current];
                  delete pace[v.current];
                }
                setWeightText(undefined);
                setCount(String(x.repsPerSet ?? 0));
                change(
                  {
                    ...v,
                    loads,
                    pace,
                    current: first.id,
                    done: sets.length ? [...v.done, v.current] : v.done,
                  },
                  { ...p, steps },
                );
              },
            }}
          />
        )}
      {x.kind === "timer" ? (
        <>
          <WidgetCard
            actions={actions}
            key={v.current}
            focus
            disabled={false}
            widget={v.timer ?? x}
            update={(timer) => {
              const plan =
                timer.intervals && timer.intervals !== x.intervals
                  ? {
                      ...p,
                      steps: p.steps.map((step) =>
                        step === x
                          ? {
                              ...step,
                              intervals: timer.intervals,
                              target: timer.target,
                            }
                          : step,
                      ),
                    }
                  : p;
              change({ ...v, timer }, plan);
            }}
          />
          <Button
            label="Complete exercise"
            tone="focus"
            disabled={!v.timer || widgetValue(v.timer) > 0}
            onPress={() =>
              change(advance(p, v), {
                ...p,
                steps: p.steps.map((a) =>
                  a === x ? { ...a, target: v.timer!.target } : a,
                ),
              })
            }
          />
        </>
      ) : (
        <>
          <LoadControl
            live={{
              actions,
              workout: true,
              label: x.label,
              guideId: x.guideId,
              toFailure:
                x.target === null || (x.kind === "sets" && !x.repsPerSet),
              settings,
              rest:
                left > 0 ? (
                  <>
                    <Text style={s.white}>
                      Rest / Next up, set {sets.length + 1}
                    </Text>
                    <Text style={s.big}>{clock(left)}</Text>
                    <View style={s.row}>
                      <Button
                        label="+15s"
                        onPress={() =>
                          change(sessionEvent(v, { type: "extend", ms: 15000 }))
                        }
                      />
                      <Button
                        tone="focus"
                        label="Skip rest"
                        onPress={() =>
                          change(sessionEvent(v, { type: "skip" }))
                        }
                      />
                    </View>
                    {settings}
                  </>
                ) : undefined,
              index: sets.length + 1,
              total: x.kind === "sets" ? x.target! : 1,
              reps: count,
              setReps: setCount,
              pace: v.pace?.[v.current],
              dispatch: (event) => change(sessionEvent(v, event)),
              complete,
              disabled,
              suggested: x.kg,
              details: x.details,
            }}
            value={weightText ?? String(load ?? "")}
            assisted={x.assisted}
            resting={left > 0}
            parts={parts}
            set={(text) => {
              setWeightText(text);
              const kg = parseWeight(text);
              if (!Number.isNaN(kg)) confirmWeight(kg);
            }}
            split={(part, next) => {
              setWeightText(undefined);
              setCount("");
              change({
                ...sessionEvent(v, { type: "split", part }),
                loads: { ...v.loads, [v.current]: next },
              });
            }}
            undo={(previous) => {
              setWeightText(undefined);
              setCount(String(previous.reps));
              change({
                ...sessionEvent(v, { type: "undoSplit" }),
                loads: { ...v.loads, [v.current]: previous.kg },
              });
            }}
          />
          {sets.length > 0 && (
            <Text style={s.sub}>
              {sets
                .map(
                  (a, j) =>
                    "Set " +
                    (j + 1) +
                    " · " +
                    (a.parts
                      ? partLabel(a.parts)
                      : a.reps +
                        " reps" +
                        (a.kg != null ? " @ " + a.kg + " kg" : "")),
                )
                .join("\n")}
            </Text>
          )}
        </>
      )}
      <View style={s.toolbar}>
        <Text accessibilityRole="header" style={s.h}>
          This workout
        </Text>
        <Button label="Edit list" onPress={() => edit(true)} />
      </View>
      <Group rows>
        {p.steps.map((a, j) => {
          const done = v.done.includes(a.id!);
          const status = v.skipped?.includes(a.id!)
            ? "Skipped"
            : done
              ? "Done"
              : i === j
                ? "Current"
                : v.timer
                  ? "Pending"
                  : undefined;
          return (
            <Pressable
              key={a.id}
              accessibilityLabel={"Go to " + a.label}
              accessibilityState={{ selected: i === j }}
              accessibilityValue={status ? { text: status } : undefined}
              accessibilityRole="button"
              disabled={!!v.timer || done || i === j}
              onPress={() =>
                change({
                  ...sessionEvent(v, { type: "leave" }),
                  current: a.id!,
                })
              }
              style={[
                s.row,
                {
                  padding: space.md,
                  borderRadius: radius.small,
                  backgroundColor: i === j ? color.tint : color.surface,
                },
              ]}
            >
              <Text style={{ color: blue, fontWeight: "700" }}>{j + 1}</Text>
              <Text style={[s.text, { flex: 1 }]}>{a.label}</Text>
              <Ionicons
                accessible={false}
                name={
                  status === "Skipped"
                    ? "play-skip-forward-outline"
                    : status === "Pending"
                      ? "time-outline"
                      : done
                        ? "checkmark"
                        : i === j
                          ? "play"
                          : "chevron-forward"
                }
                color={
                  status === "Skipped"
                    ? muted
                    : done
                      ? color.success
                      : i === j
                        ? blue
                        : muted
                }
                size={22}
              />
            </Pressable>
          );
        })}
      </Group>
      <Button
        label="Review & finish"
        onPress={() => change({ ...v, review: true })}
      />
    </View>
  );
  return (
    <TrainPage
      scroll={scroll}
      start={
        x.kind !== "timer" && !left && v.pace?.[v.current]?.started == null
          ? () => change(sessionEvent(v, { type: "start" }))
          : undefined
      }
    >
      {content}
    </TrainPage>
  );
}
