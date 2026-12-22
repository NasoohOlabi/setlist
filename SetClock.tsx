import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Button, Field, s } from "./ui";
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
  promptOnly = false,
}: {
  focus?: boolean;
  promptOnly?: boolean;
  pace?: Pace;
  dispatch: (event: Event) => void;
}) {
  const [, tick] = useState(0);
  const started = pace?.started;
  useEffect(() => {
    if (started != null) return subscribeClock(() => tick((n) => n + 1));
  }, [started]);
  if (started == null && promptOnly) return null;
  if (started == null)
    return (
      <Button
        tone={focus ? "focus" : "soft"}
        label="Start set"
        onPress={() => dispatch({ type: "start" })}
      />
    );
  const now = nowMs();
  if (focus)
    return (
      <Text
        style={{
          color: "#ffcf38",
          fontWeight: "800",
          fontSize: 26,
          fontVariant: ["tabular-nums"],
        }}
      >
        {elapsed(started, now)}
      </Text>
    );
  if (promptOnly && now - started < checkInMs) return null;
  return (
    <View style={{ gap: 8 }}>
      {!promptOnly && (
        <Text style={s.white}>Set time {elapsed(started, now)}</Text>
      )}
      {now - started >= checkInMs && (
        <View
          style={{ backgroundColor: "white", borderRadius: 12, padding: 12 }}
        >
          <Field
            label="What made this set take longer? (optional)"
            value={pace?.reason ?? ""}
            set={(text) => dispatch({ type: "reason", text })}
          />
        </View>
      )}
    </View>
  );
}
