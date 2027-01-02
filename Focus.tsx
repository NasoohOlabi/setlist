import type { TextInput as NativeInput } from "react-native";
import React from "react";
import { Keyboard, View, Text } from "react-native";
import { Button, Input, Pressable, s, color, size, radius, space } from "./ui";
import { Motion } from "./Motion";
import {
  availability,
  catalog,
  workoutModel,
  modelFromLabel,
} from "./catalog.ts";
import { SetClock } from "./SetClock";
import {
  displayGuide,
  selectionModels,
  guides,
  type GuideId,
} from "./guides.ts";
import { partLabel, type Part, type Event, type Pace } from "./pace.ts";
import { parseWeight } from "./training";

export type CompletedSet = {
  reps: number;
  kg?: number | null;
  parts?: Part[];
};

export type LiveSet = {
  workout?: boolean;
  label: string;
  guideId?: GuideId;
  rest?: React.ReactNode;
  actions?: React.ReactNode;
  goal?: string;
  index: number;
  total: number;
  completedSets?: CompletedSet[];
  reps: string;
  setReps: (text: string) => void;
  pace?: Pace;
  dispatch: (event: Event) => void;
  complete: () => void;
  disabled: boolean;
  suggested?: number | null;
  details?: string;
};

function Counter({
  label,
  value,
  set,
  weight = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  weight?: boolean;
}) {
  const ref = React.useRef<React.ComponentRef<typeof NativeInput>>(null);
  const n = weight ? parseWeight(value) : Number(value);
  function adjust(dir: number) {
    const next = (n ?? 0) + dir * (weight ? 2.5 : 1);
    const disabled =
      !Number.isFinite(next) || next < 0 || (!weight && next > 9999);
    return (
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        accessibilityLabel={
          (dir > 0 ? "Increase " : "Decrease ") +
          (weight ? "by 2.5 kg" : "reps")
        }
        style={{
          opacity: disabled ? 0.35 : 1,
          ...s.icon,
          backgroundColor: color.liveControl,
        }}
        onPress={() => set(String(Math.round(next * 1000) / 1000))}
      >
        <Text style={{ color: color.accent, fontSize: size.section, fontWeight: "700" }}>
          {dir > 0 ? "+" : "−"}
        </Text>
      </Pressable>
    );
  }
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: 140,
        gap: 2,
      }}
    >
      <Text
        style={{
          color: color.liveMuted,
          textAlign: "center",
          fontSize: size.micro,
          fontWeight: "600",
        }}
      >
        {weight ? label : "Actual reps"}
      </Text>
      <View style={[s.row, { gap: 0 }]}>
        {adjust(-1)}
        <Input
          bare
          ref={ref}
          accessibilityLabel={label}
          value={value}
          onFocus={() => ref.current?.setSelection(0, value.length)}
          onChangeText={(v) =>
            set(weight ? v : v.replace(/\D/g, "").slice(0, 4))
          }
          keyboardType={weight ? "decimal-pad" : "number-pad"}
          placeholder={weight ? "—" : "0"}
          placeholderTextColor={color.liveMuted}
          style={{
            flex: 1,
            minWidth: 44,
            minHeight: 48,
            textAlign: "center",
            padding: 0,
            fontWeight: "700",
            fontSize: value.length > 4 ? size.body : size.heading,
            color: color.surface,
            fontVariant: ["tabular-nums"],
          }}
        />
        {adjust(1)}
      </View>
    </View>
  );
}

function SetProgressStrip({
  index,
  total,
  completedSets,
}: {
  index: number;
  total: number;
  completedSets?: CompletedSet[];
}) {
  if (total <= 6) {
    return (
      <View style={[s.row, { gap: space.xs }]}>
        {Array.from({ length: total }, (_, idx) => {
          const done = completedSets?.[idx];
          const current = idx === index - 1;
          const chipLabel = done
            ? done.parts
              ? "✓ " + done.reps + "r"
              : "✓ " +
                done.reps +
                (done.kg != null ? "×" + done.kg : "r")
            : idx < index - 1
              ? "✓ S" + (idx + 1)
              : "Set " + (idx + 1);
          return (
            <View
              key={idx}
              style={{
                flex: 1,
                borderRadius: radius.small,
                paddingVertical: space.xs,
                paddingHorizontal: space.xs,
                alignItems: "center",
                backgroundColor: current
                  ? color.liveControl
                  : color.liveCard,
                borderWidth: 1,
                borderColor:
                  done || idx < index - 1
                    ? color.liveSuccess
                    : current
                      ? color.accent
                      : color.liveBorder,
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  fontSize: size.micro,
                  fontWeight: current || done ? "700" : "500",
                  fontVariant: ["tabular-nums"],
                  color:
                    done || idx < index - 1
                      ? color.liveSuccess
                      : current
                        ? color.accent
                        : color.liveMuted,
                }}
              >
                {chipLabel}
              </Text>
            </View>
          );
        })}
      </View>
    );
  }
  const steps = Math.min(total, 12);
  return (
    <View style={[s.row, { gap: space.xs }]}>
      {Array.from({ length: steps }, (_, i) => (
        <View
          key={i}
          style={{
            height: 5,
            borderRadius: radius.pill,
            flex: 1,
            backgroundColor:
              i < Math.ceil((index * steps) / total)
                ? color.accent
                : color.liveDivider,
          }}
        />
      ))}
    </View>
  );
}

export function Focus({
  live,
  value,
  set,
  assisted,
  drop,
  undo,
  parts,
}: {
  live: LiveSet;
  value: string;
  set: (v: string) => void;
  assisted?: boolean;
  drop?: () => void;
  undo: (part: Part) => void;
  parts: Part[];
}) {
  const id = displayGuide(live.label, !!assisted, live.guideId);
  const chosen =
    workoutModel(live.label) ??
    (/\b[MP]\d{3}\b/i.test(live.label)
      ? modelFromLabel(live.label)
      : undefined);
  const animation = chosen ?? id;
  const model = chosen ?? (id && selectionModels[id]);
  const { index, total, pace, dispatch, suggested, completedSets } = live;
  const last = parts.at(-1);
  const [typing, setTyping] = React.useState(false);
  const [showFullCue, setShowFullCue] = React.useState(false);
  React.useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setTyping(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const cueLine = [
    chosen ? availability(chosen) + " · " + catalog[chosen].movement : "",
    live.details ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <View style={s.hero}>
      <View style={[s.wrap, { gap: space.xs }]}>
        <View style={{ flexGrow: 1, flexBasis: 140, gap: 2 }}>
          <Text
            style={{
              fontSize: size.micro,
              fontWeight: "700",
              color: color.accent,
            }}
          >
            {model
              ? model.startsWith("Pure")
                ? "Pure Strength"
                : "Selection · " + model
              : live.rest
                ? "Rest"
                : id
                  ? guides[id][1].toLowerCase() === live.label.toLowerCase()
                    ? "Strength"
                    : guides[id][1]
                  : "Strength"}
          </Text>
          <Text style={s.liveTitle}>{live.label}</Text>
        </View>
        {live.actions}
        {!live.rest && <SetClock pace={pace} dispatch={dispatch} focus />}
      </View>
      {live.rest ? (
        live.rest
      ) : (
        <>
          {!!cueLine && (
            <Text
              numberOfLines={showFullCue ? undefined : 2}
              onPress={() => setShowFullCue((v) => !v)}
              style={{
                color: color.liveMuted,
                fontSize: size.caption,
                lineHeight: 18,
              }}
            >
              {cueLine}
            </Text>
          )}
          {animation && (
            <Motion
              compact={live.workout}
              hidden={typing}
              key={animation}
              id={animation}
            />
          )}
          <SetProgressStrip
            index={index}
            total={total}
            completedSets={completedSets}
          />
          <View style={[s.toolbar, { paddingVertical: 0 }]}>
            <Text style={s.white}>
              Set {index} of {total}
              {live.goal && ` · ${live.goal}`}
            </Text>
            {suggested != null && !value ? (
              <Button
                compact
                tone="focus"
                label={"Use suggested " + suggested + " kg"}
                onPress={() => set(String(suggested))}
              />
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Change mid-set"
                disabled={!drop}
                onPress={drop}
                hitSlop={9}
                style={
                  drop
                    ? {
                        backgroundColor: color.liveControl,
                        paddingHorizontal: space.sm,
                        borderRadius: radius.pill,
                      }
                    : undefined
                }
              >
                <Text
                  style={{
                    color: drop ? color.accent : color.liveMuted,
                    fontSize: size.label,
                    fontWeight: "700",
                  }}
                >
                  {drop ? "Drop set ↓" : ""}
                </Text>
              </Pressable>
            )}
          </View>
          {last && (
            <View style={[s.liveTray, s.row]}>
              <Text style={{ color: color.surface, fontSize: size.caption, flex: 1 }}>
                {partLabel(parts)}. Count new reps only.
              </Text>
              <Button compact tone="live" label="Undo split" onPress={() => undo(last)} />
            </View>
          )}
          <View style={s.liveTray}>
            <View style={[s.wrap, { gap: space.sm }]}>
              <Counter
                weight
                label={assisted ? "Assistance (kg)" : "Weight (kg)"}
                value={value}
                set={set}
              />
              <Counter label="Reps" value={live.reps} set={live.setReps} />
            </View>
          </View>
          {Number.isNaN(parseWeight(value)) && (
            <Text style={{ color: color.accent, fontSize: size.caption }}>
              Enter a valid weight.
            </Text>
          )}
          <SetClock pace={pace} dispatch={dispatch} />
          <Button
            label="Complete set"
            tone="focus"
            disabled={live.disabled}
            onPress={live.complete}
          />
        </>
      )}
    </View>
  );
}

export function FocusVisual({ id }: { id: GuideId }) {
  return <Motion compact key={id} id={id} />;
}
