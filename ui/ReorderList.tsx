import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Alert, ScrollView, View, type LayoutRectangle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { blue, color, ice, muted, radius, s, space, target } from "./styles.ts";

type Drag = { from: number; to: number; start: number; delta: number; offset: number };

// Keep the layout fixed until drop. Transforms make room for the lifted row
// without changing the measured hit zones, even when titles wrap.
export function ReorderList({
  rows,
  move,
  footer,
}: {
  rows: { key: string; label: string; content: React.ReactNode }[];
  move: (from: number, to: number) => void;
  footer: React.ReactNode;
}) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const viewport = useRef({ height: 0, offset: 0 });
  const layouts = useRef(new Map<string, LayoutRectangle>());
  const [drag, show] = useState<Drag>();
  const active = useRef<Drag | undefined>(undefined);
  const moved = useRef(false);
  const frame = useRef<number | undefined>(undefined);
  function stopScroll() {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
  }
  useEffect(() => stopScroll, []);

  function update(pageY: number) {
    const d = active.current;
    if (!d) return;
    if (Math.abs(pageY - d.start) > space.sm) moved.current = true;
    if (!moved.current) return;
    const boxes = rows.map((row) => layouts.current.get(row.key)!);
    const origin = boxes[d.from];
    const last = boxes[boxes.length - 1];
    const view = viewport.current;
    const delta = Math.min(
      last.y + last.height - origin.height - origin.y,
      Math.max(-origin.y, pageY - d.start + view.offset - d.offset),
    );
    let to = d.from;
    while (to > 0 && origin.y + delta < boxes[to - 1].y + boxes[to - 1].height / 2) to--;
    while (
      to < boxes.length - 1 &&
      origin.y + origin.height + delta > boxes[to + 1].y + boxes[to + 1].height / 2
    )
      to++;
    active.current = { ...d, delta, to };
    show(active.current);

    // Keep following a held finger at either edge, even without move events.
    stopScroll();
    const top = origin.y + delta - view.offset;
    const direction =
      top < space.page ? -1 : top + origin.height > view.height - space.page ? 1 : 0;
    const max = Math.max(0, last.y + last.height - view.height);
    if ((direction < 0 && view.offset > 0) || (direction > 0 && view.offset < max)) {
      frame.current = requestAnimationFrame(() => {
        view.offset = Math.max(0, Math.min(max, view.offset + direction * space.sm));
        scroll.current?.scrollTo({ y: view.offset, animated: false });
        update(pageY);
      });
    }
  }

  function commit(from: number, to: number) {
    move(from, to);
    AccessibilityInfo.announceForAccessibility(
      rows[from].label + ", position " + (to + 1) + " of " + rows.length,
    );
  }
  function finish(cancel: boolean) {
    stopScroll();
    const d = active.current;
    active.current = undefined;
    show(undefined);
    if (!d || cancel) return;
    if (d.from !== d.to) commit(d.from, d.to);
    else if (!moved.current) {
      Alert.alert(
        "Move " + rows[d.from].label,
        undefined,
        [
          ...(d.from > 0 ? [{ text: "Move up", onPress: () => commit(d.from, d.from - 1) }] : []),
          ...(d.from + 1 < rows.length
            ? [{ text: "Move down", onPress: () => commit(d.from, d.from + 1) }]
            : []),
          { text: "Cancel", style: "cancel" },
        ],
        { cancelable: true },
      );
    }
  }
  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: space.sm }}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={!drag}
      onStartShouldSetResponderCapture={() => !!active.current}
      removeClippedSubviews={false}
      onLayout={(e) => {
        viewport.current.height = e.nativeEvent.layout.height;
      }}
      onScroll={(e) => {
        if (!active.current) viewport.current.offset = e.nativeEvent.contentOffset.y;
      }}
      scrollEventThrottle={16}
    >
      <View
        style={{
          backgroundColor: color.surface,
          borderRadius: radius.group,
          borderWidth: 1,
          borderColor: color.cardBorder,
          overflow: "hidden",
        }}
      >
        {rows.map(({ key, label, content }, i) => {
          const lifted = drag?.from === i;
          const height = drag ? layouts.current.get(rows[drag.from].key)!.height : 0;
          const shift = !drag
            ? 0
            : lifted
              ? drag.delta
              : i > drag.from && i <= drag.to
                ? -height
                : i < drag.from && i >= drag.to
                  ? height
                  : 0;
          return (
            <View
              key={key}
              onLayout={(e) => {
                layouts.current.set(key, e.nativeEvent.layout);
              }}
              style={[
                s.row,
                {
                  gap: 0,
                  minHeight: 60,
                  paddingRight: space.xs,
                  transform: [{ translateY: shift }],
                },
                lifted && {
                  zIndex: 1,
                  elevation: 5,
                  backgroundColor: ice,
                  borderRadius: radius.medium,
                },
              ]}
            >
              {rows.length > 1 ? (
                <View
                  accessible
                  accessibilityRole="adjustable"
                  accessibilityLabel={"Reorder " + label}
                  accessibilityValue={{ min: 1, now: i + 1, max: rows.length }}
                  accessibilityHint="Drag or tap to move"
                  accessibilityActions={[
                    { name: "decrement", label: "Move up" },
                    { name: "increment", label: "Move down" },
                  ]}
                  onAccessibilityAction={({ nativeEvent }) => {
                    if (!["increment", "decrement"].includes(nativeEvent.actionName)) return;
                    const to = i + (nativeEvent.actionName === "increment" ? 1 : -1);
                    if (rows[to]) commit(i, to);
                  }}
                  style={[s.icon, { alignSelf: "stretch" }]}
                  onStartShouldSetResponder={() =>
                    !active.current && rows.every((row) => layouts.current.has(row.key))
                  }
                  onResponderGrant={(e) => {
                    moved.current = false;
                    active.current = {
                      from: i,
                      to: i,
                      start: e.nativeEvent.pageY,
                      delta: 0,
                      offset: viewport.current.offset,
                    };
                    show(active.current);
                  }}
                  onResponderMove={(e) => update(e.nativeEvent.pageY)}
                  onResponderRelease={() => finish(false)}
                  onResponderTerminationRequest={() => false}
                  onResponderTerminate={() => finish(true)}
                >
                  <Ionicons
                    accessible={false}
                    name="reorder-three-outline"
                    size={24}
                    color={lifted ? blue : muted}
                  />
                </View>
              ) : (
                <View style={{ width: space.page }} />
              )}
              {content}
              {i > 0 && !lifted && (
                <View
                  style={{
                    position: "absolute",
                    top: 0,
                    left: target,
                    right: space.page,
                    height: 1,
                    backgroundColor: color.divider,
                  }}
                />
              )}
            </View>
          );
        })}
        {footer}
      </View>
    </ScrollView>
  );
}
