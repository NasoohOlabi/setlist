import React from "react";
import { Keyboard, View, Text, TextInput, Pressable } from "react-native";
import { Button, s } from "./ui";
import { Motion } from "./Motion";
import { availability, catalog, workoutModel, modelFromLabel } from "./catalog.ts";
import { SetClock } from "./SetClock";
import {
  displayGuide,
  selectionModels,
  guides,
  type GuideId,
} from "./guides.ts";
import { partLabel, type Part, type Event, type Pace } from "./pace.ts";
import { parseWeight } from "./training";

export type LiveSet = {
  workout?: boolean;
  label: string;
  guideId?: GuideId;
  rest?: React.ReactNode;
  actions?: React.ReactNode;
  settings?: React.ReactNode;
  toFailure?: boolean;
  index: number;
  total: number;
  reps: string;
  setReps: (text: string) => void;
  pace?: Pace;
  dispatch: (event: Event) => void;
  complete: () => void;
  disabled: boolean;
  suggested?: number | null;
  details?: string;
};
const yellow = "#ffcf38";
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
  const ref = React.useRef<React.ComponentRef<typeof TextInput>>(null);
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
          opacity: disabled ? 0.38 : 1,
          width: 40,
          height: 44,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#24252b",
        }}
        onPress={() => set(String(Math.round(next * 1000) / 1000))}
      >
        <Text style={{ color: yellow, fontSize: 23 }}>
          {dir > 0 ? "+" : "−"}
        </Text>
      </Pressable>
    );
  }
  return (
    <View
      style={{
        flex: 1,
        borderTopWidth: 1,
        borderColor: "#494a50",
        gap: 3,
        paddingTop: 7,
      }}
    >
      <Text style={{ color: "#c8c8d0", textAlign: "center", fontSize: 12 }}>
        {label}
      </Text>
      <View style={[s.row, { gap: 0 }]}>
        {adjust(-1)}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          value={value}
          onFocus={() => ref.current?.setSelection(0, value.length)}
          onChangeText={(v) =>
            set(weight ? v : v.replace(/\D/g, "").slice(0, 4))
          }
          keyboardType={weight ? "decimal-pad" : "number-pad"}
          placeholder={weight ? "—" : "0"}
          placeholderTextColor="#a8a8ae"
          style={{
            flex: 1,
            minHeight: 46,
            textAlign: "center",
            padding: 0,
            fontWeight: "800",
            fontSize: value.length > 4 ? 16 : 22,
            color: "white",
          }}
        />
        {adjust(1)}
      </View>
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
  const chosen = workoutModel(live.label) ?? (/\b[MP]\d{3}\b/i.test(live.label)
    ? modelFromLabel(live.label)
    : undefined);
  const animation = chosen ?? id;
  const model = chosen ?? (id && selectionModels[id]);
  const { index, total, pace, dispatch, suggested } = live;
  const last = parts.at(-1);
  const steps = Math.min(total, 12);
  const [typing, setTyping] = React.useState(false);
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
  return (
    <View
      style={{
        backgroundColor: "#141519",
        borderRadius: 24,
        padding: 14,
        gap: 10,
        marginHorizontal: -10,
      }}
    >
      <View style={[s.row, { flexWrap: "wrap" }]}>
        <View style={{ flexGrow: 1, flexBasis: 140, gap: 4 }}>
          <Text
            style={{
              color: yellow,
              fontWeight: "800",
              fontSize: 11,
              letterSpacing: 1.5,
            }}
          >
            {model
              ? model.startsWith("Pure") ? "PURE STRENGTH" : "SELECTION \u00b7 " + model
              : live.rest
                ? "REST"
                : id
                  ? guides[id][1].toLowerCase() === live.label.toLowerCase()
                    ? "STRENGTH"
                    : guides[id][1].toUpperCase()
                  : "STRENGTH"}
          </Text>
          <Text
            style={{
              color: "white",
              fontSize: 21,
              fontStyle: "italic",
              fontWeight: "900",
              letterSpacing: -0.7,
            }}
          >
            {live.label}
          </Text>
        </View>
        {live.actions}
        {!live.rest && <SetClock pace={pace} dispatch={dispatch} focus />}
      </View>
      {live.rest ? (
        live.rest
      ) : (
        <>
          {chosen && (
            <Text style={{ color: "white" }}>
              {availability(chosen)} {"\u00b7"} {catalog[chosen].movement}
            </Text>
          )}
          {!!live.details && (
            <Text style={{ color: "#d5d6dc" }}>{live.details}</Text>
          )}
          <View
            style={
              typing ? { height: 0, overflow: "hidden", opacity: 0 } : undefined
            }
            accessibilityElementsHidden={typing}
            importantForAccessibility={typing ? "no-hide-descendants" : "auto"}
          >
            {animation && <Motion compact={live.workout} key={animation} id={animation} />}
          </View>
          <View style={[s.row, { gap: 5 }]}>
            {Array.from({ length: steps }, (_, i) => (
              <View
                key={i}
                style={{
                  height: 5,
                  borderRadius: 4,
                  flex: 1,
                  backgroundColor:
                    i < Math.ceil((index * steps) / total) ? yellow : "#38383d",
                }}
              />
            ))}
          </View>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Text style={{ fontWeight: "700", color: "white" }}>
              Set {index} of {total}
              {live.toFailure ? " / To failure" : ""}
            </Text>
            {suggested != null && !value ? (
              <Button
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
              >
                <Text
                  style={{
                    color: drop ? yellow : "#babac1",
                    fontWeight: "700",
                  }}
                >
                  {drop ? "Drop set ↓" : ""}
                </Text>
              </Pressable>
            )}
          </View>
          {live.settings}
          {last && (
            <View style={s.row}>
              <Text style={{ color: "white", flex: 1 }}>
                {partLabel(parts)}. Count new reps only.
              </Text>
              <Button label="Undo split" onPress={() => undo(last)} />
            </View>
          )}
          <Text style={{ color: "#c8c8d0", fontSize: 13 }}>
            Tap a number to edit. Timing is optional.
          </Text>
          <View style={s.row}>
            <Counter
              weight
              label={assisted ? "Assistance (kg)" : "Weight (kg)"}
              value={value}
              set={set}
            />
            <Counter label="Reps" value={live.reps} set={live.setReps} />
          </View>
          {Number.isNaN(parseWeight(value)) && (
            <Text style={{ color: yellow }}>Enter a valid weight.</Text>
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
