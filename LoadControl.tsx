import type { TextInput as NativeInput } from "react-native";
import { identifyGuide } from "./guides.ts";
import { Focus, type LiveSet } from "./Focus";
import React, { useState } from "react";
import { Text, View } from "react-native";
import {
  Sheet,
  Button,
  Input,
  Pressable,
  s,
  blue,
  ice,
  muted,
  color,
  size,
  radius,
} from "./ui";
import { parseWeight } from "./training";
import { type Part } from "./pace.ts";

function Stepper({
  label,
  value,
  set,
  live = false,
}: {
  live?: boolean;
  label: string;
  value: string;
  set: (text: string) => void;
}) {
  const input = React.useRef<React.ComponentRef<typeof NativeInput>>(null);
  const kg = parseWeight(value);
  const step = (delta: number) => {
    const disabled = (!Number.isFinite(kg) && !!value) || (kg ?? 0) + delta < 0;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          (delta < 0 ? "Decrease" : "Increase") +
          " by " +
          Math.abs(delta) +
          " kg"
        }
        disabled={disabled}
        onPress={() =>
          set(String(Math.round(((kg ?? 0) + delta) * 1000) / 1000))
        }
        style={[
          s.icon,
          {
            backgroundColor: live ? color.liveControl : ice,
            borderRadius: radius.small,
            flex: 1,
            opacity: disabled ? 0.4 : 1,
          },
        ]}
      >
        <Text
          style={{
            fontWeight: "700",
            color: live ? color.accent : blue,
            fontSize: size.secondary,
          }}
        >
          {delta > 0 ? "+" : ""}
          {delta}
        </Text>
      </Pressable>
    );
  };
  return (
    <View style={[s.row, { gap: 4, flexWrap: "wrap" }]}>
      {step(-5)}
      {step(-2.5)}
      <Input
        bare={live}
        placeholderTextColor={live ? color.liveMuted : muted}
        value={value}
        onChangeText={set}
        ref={input}
        onFocus={() => {
          if (value) input.current?.setSelection(0, value.length);
        }}
        placeholder="kg"
        accessibilityLabel={label}
        keyboardType="decimal-pad"
        style={[
          {
            ...(live && {
              color: color.surface,
              minHeight: 48,
              paddingVertical: 0,
            }),
            minWidth: 64,
            flex: 1.75,
            paddingHorizontal: 3,
            textAlign: "center",
            fontWeight: "700",
            fontSize: size.heading,
          },
        ]}
      />
      {step(2.5)}
      {step(5)}
    </View>
  );
}
export function LoadControl({
  value,
  set,
  assisted,
  resting,
  parts = [],
  split,
  undo,
  live,
}: {
  value: string;
  set: (text: string) => void;
  assisted?: boolean;
  live: LiveSet;
  resting: boolean;
  parts?: Part[];
  split: (part: Part, next: number) => void;
  undo: (previous: Part) => void;
}) {
  const [open, show] = useState(false);
  const [reps, count] = useState("");
  const [next, choose] = useState("");
  const kg = parseWeight(value),
    target = parseWeight(next);
  const rotary =
    identifyGuide(live.label, false, live.guideId) === "rotaryPress";
  const label = rotary
    ? "Total plates (kg)"
    : assisted
      ? "Assistance (kg)"
      : "Weight (kg)";
  const valid = kg != null && Number.isFinite(kg);

  const openSplit = () => {
    count("");
    choose(String(kg));
    show(true);
  };
  return (
    <View collapsable={false} style={{ gap: 6 }}>
      <Focus
        live={
          resting
            ? {
                ...live,
                rest: (
                  <>
                    {live.rest}
                    <Text style={s.white}>Next set / {label}</Text>
                    <Stepper live label={label} value={value} set={set} />
                    {Number.isNaN(kg) && (
                      <Text style={{ color: color.accent }}>
                        Enter a valid weight.
                      </Text>
                    )}
                  </>
                ),
              }
            : live
        }
        value={value}
        set={set}
        assisted={assisted}
        parts={parts}
        undo={undo}
        drop={valid && !resting ? openSplit : undefined}
      />
      {open && (
        <Sheet visible title="Keep this set going" close={() => show(false)}>
          <Text style={s.text}>How many reps did you finish at {kg} kg?</Text>
          <Input
            autoFocus
            accessibilityLabel="Reps already done"
            keyboardType="number-pad"
            placeholder="Reps"

            value={reps}
            onChangeText={(v) => count(v.replace(/\D/g, "").slice(0, 4))}
          />
          <Text style={s.text}>
            Next {assisted ? "assistance" : "weight"} (kg)
          </Text>
          <Stepper label="Next weight (kg)" value={next} set={choose} />
          <Text style={s.sub}>
            {rotary
              ? "Secure the arm before changing plates evenly on both sides."
              : "Let the stack settle before moving the pin."}{" "}
            Your set timer keeps running.
          </Text>
          <Button
            tone="primary"
            label="Continue set"
            disabled={
              !valid ||
              !Number(reps) ||
              target == null ||
              !Number.isFinite(target) ||
              target === kg
            }
            onPress={() => {
              split({ kg: kg!, reps: Number(reps) }, target!);
              show(false);
            }}
          />
          <Button label="Cancel" onPress={() => show(false)} />
        </Sheet>
      )}
    </View>
  );
}
