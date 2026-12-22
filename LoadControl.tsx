import { Focus, type LiveSet } from "./Focus";
import React, { useState } from "react";
import {
  Modal,
  Text,
  TextInput,
  View,
  Pressable,
  KeyboardAvoidingView,
  ScrollView,
} from "react-native";
import { Button, blue, ice, s } from "./ui";
import { parseWeight } from "./training";
import { partLabel, type Part } from "./pace.ts";

function Stepper({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (text: string) => void;
}) {
  const input = React.useRef<React.ComponentRef<typeof TextInput>>(null);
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
        style={({ pressed }) => ({
          backgroundColor: ice,
          minWidth: 44,
          minHeight: 48,
          justifyContent: "center",
          alignItems: "center",
          borderRadius: 12,
          flex: 1,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        })}
      >
        <Text style={{ fontWeight: "700", color: blue, fontSize: 15 }}>
          {delta > 0 ? "+" : ""}
          {delta}
        </Text>
      </Pressable>
    );
  };
  return (
    <View style={[s.row, { gap: 5, flexWrap: "wrap" }]}>
      {step(-5)}
      {step(-2.5)}
      <TextInput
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
          s.field,
          {
            minWidth: 72,
            flex: 1.75,
            paddingHorizontal: 3,
            textAlign: "center",
            fontWeight: "800",
            fontSize: 19,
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
  live?: LiveSet;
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
  const label = assisted ? "Assistance (kg)" : "Weight (kg)";
  const valid = kg != null && Number.isFinite(kg);
  const previous = parts.at(-1);
  const openSplit = () => {
    count("");
    choose(String(kg));
    show(true);
  };
  return (
    <View collapsable={false} style={{ gap: 6 }}>
      {live ? (
        <Focus
          live={live}
          value={value}
          set={set}
          assisted={assisted}
          parts={parts}
          undo={undo}
          drop={valid ? openSplit : undefined}
        />
      ) : (
        <>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Text style={[s.text, { fontWeight: "700" }]}>
              {resting ? "Next set / " : ""}
              {label}
            </Text>
            {!resting && (
              <Pressable
                accessibilityRole="button"
                disabled={!valid}
                accessibilityLabel="Change mid-set"
                hitSlop={8}
                onPress={openSplit}
                style={{
                  opacity: valid ? 1 : 0.45,
                  minHeight: 32,
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: blue, fontWeight: "700" }}>
                  Change mid-set
                </Text>
              </Pressable>
            )}
          </View>
          <Stepper label={label} value={value} set={set} />
          {previous && (
            <View style={s.row}>
              <Text style={[s.sub, { flex: 1 }]}>
                Done: {partLabel(parts)}. Count only new reps below.
              </Text>
              <Button label="Undo split" onPress={() => undo(previous)} />
            </View>
          )}
        </>
      )}
      {open && (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => show(false)}
        >
          <KeyboardAvoidingView
            behavior="padding"
            style={{
              flex: 1,
              backgroundColor: "#101E4088",
              justifyContent: "center",
              padding: 14,
            }}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{
                flexGrow: 0,
                backgroundColor: "white",
                borderRadius: 20,
              }}
              contentContainerStyle={{ padding: 16, gap: 12 }}
            >
              <Text style={s.h}>Keep this set going</Text>
              <Text style={s.text}>
                How many reps did you finish at {kg} kg?
              </Text>
              <TextInput
                autoFocus
                accessibilityLabel="Reps already done"
                keyboardType="number-pad"
                placeholder="Reps"
                style={s.field}
                value={reps}
                onChangeText={(v) => count(v.replace(/\D/g, "").slice(0, 4))}
              />
              <Text style={s.text}>
                Next {assisted ? "assistance" : "weight"} (kg)
              </Text>
              <Stepper label="Next weight (kg)" value={next} set={choose} />
              <Text style={s.sub}>
                Let the stack settle before moving the pin. Your set timer keeps
                running.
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
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </View>
  );
}
