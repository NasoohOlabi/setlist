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
}: {
  pace?: Pace;
  dispatch: (event: Event) => void;
}) {
  const [, tick] = useState(0);
  const started = pace?.started;
  useEffect(() => {
    if (started != null) return subscribeClock(() => tick((n) => n + 1));
  }, [started]);
  if (started == null)
    return (
      <Button label="Start set" onPress={() => dispatch({ type: "start" })} />
    );
  const now = nowMs();
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.white}>Set time {elapsed(started, now)}</Text>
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
