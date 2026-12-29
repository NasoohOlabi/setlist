import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Button, Field, color, size, radius, space } from "./ui";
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
  if (started == null && !focus) return null;
  if (started == null)
    return (
      <Button
        tone="focus"
        label="Start set"
        onPress={() => dispatch({ type: "start" })}
      />
    );
  const now = nowMs();
  if (focus)
    return (
      <Text
        style={{
          color: color.accent,
          fontWeight: "700",
          fontSize: size.section,
          fontVariant: ["tabular-nums"],
        }}
      >
        {elapsed(started, now)}
      </Text>
    );
  if (now - started < checkInMs) return null;
  return (
    <View
      style={{
        backgroundColor: color.surface,
        borderRadius: radius.small,
        padding: space.md,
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
