import React, { useEffect, useState } from "react";
import { Keyboard, ScrollView, View } from "react-native";
import { Button, color, s, space } from "./ui";

export type TrainScroll = React.Ref<React.ComponentRef<typeof ScrollView>>;

export function TrainPage({
  scroll,
  start,
  children,
}: {
  scroll: TrainScroll;
  start?: () => void;
  children: React.ReactNode;
}) {
  const [typing, setTyping] = useState(() => Keyboard.isVisible?.() ?? false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return (
    <>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.page}
      >
        {children}
      </ScrollView>
      {start && !typing && (
        <View
          style={{
            paddingHorizontal: space.page,
            paddingVertical: space.xs,
            backgroundColor: color.surface,
            borderTopWidth: 1,
            borderTopColor: color.cardBorder,
          }}
        >
          <Button tone="primary" icon="play" label="Start set" onPress={start} />
        </View>
      )}
    </>
  );
}
