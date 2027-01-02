import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Field, color, size, radius, space } from "./ui";
import {
  checkInMs,
  elapsed,
  nowMs,
  subscribeClock,
  type Pace,
  type Event,
} from "./pace.ts";

export function SetClock({
  pace,
  dispatch,
  focus = false,
}: {
  focus?: boolean;
  pace?: Pace;
  dispatch: (event: Event) => void;
}) {
  const [, tick] = useState(0);
  const started = pace?.started;
  useEffect(() => {
    if (started != null) return subscribeClock(() => tick((n) => n + 1));
  }, [started]);
  if (started == null) return null;
  const now = nowMs();
  if (focus)
    return (
      <View
        style={{
          backgroundColor: color.liveCard,
          borderWidth: 1,
          borderColor: color.accent,
          borderRadius: radius.pill,
          paddingHorizontal: space.sm,
          paddingVertical: space.xs,
        }}
      >
        <Text
          style={{
            color: color.accent,
            fontWeight: "700",
            fontSize: size.heading,
            fontVariant: ["tabular-nums"],
          }}
        >
          {elapsed(started, now)}
        </Text>
      </View>
    );
  if (now - started < checkInMs) return null;
  return (
    <View
      style={{
        backgroundColor: color.surface,
        borderRadius: radius.small,
        padding: space.sm,
      }}
    >
      <Field
        label="What made this set take longer? (optional)"
        value={pace?.reason ?? ""}
        set={(text) => dispatch({ type: "reason", text })}
      />
    </View>
  );
}
