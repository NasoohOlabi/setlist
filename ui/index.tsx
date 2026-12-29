import React, { useState } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Modal,
  Pressable as NativePressable,
  ScrollView,
  Text,
  TextInput as NativeInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { MD3LightTheme, PaperProvider } from "react-native-paper";
import Ionicons from "@expo/vector-icons/Ionicons";
import { blue, color, ink, muted, radius, s, size, space, target } from "./styles.ts";
export * from "./styles.ts";
export { Tooltip } from "react-native-paper";

const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: blue,
    background: color.canvas,
    surface: color.surface,
    onSurface: ink,
    inverseSurface: color.live,
    inverseOnSurface: color.surface,
  },
};

const ReducedMotion = React.createContext(false);
export function useReducedMotion() {
  return React.useContext(ReducedMotion);
}

export function OneUIProvider({ children }: React.PropsWithChildren) {
  // Avoid starting automatic playback until Android has supplied the preference.
  const [reduced, setReduced] = useState(true);
  React.useEffect(() => {
    let pending = true;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      pending = false;
      setReduced(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (pending) setReduced(value);
      })
      .catch(() => {
        /* Keep autoplay off when the Android setting is unavailable. */
      });
    return () => {
      pending = false;
      subscription.remove();
    };
  }, []);
  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme}>
        <ReducedMotion.Provider value={reduced}>{children}</ReducedMotion.Provider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

export function Screen({ children, inset }: React.PropsWithChildren<{ inset?: boolean }>) {
  return (
    <SafeAreaView style={[s.screen, inset && { paddingHorizontal: space.page }]}>
      {children}
    </SafeAreaView>
  );
}

export function PageModal({
  close,
  children,
  inset,
  keyboard,
}: React.PropsWithChildren<{
  close: () => void;
  inset?: boolean;
  keyboard?: boolean;
}>) {
  const reduced = useReducedMotion();
  return (
    <Modal visible animationType={reduced ? "none" : "slide"} onRequestClose={close}>
      <Screen inset={inset}>
        {keyboard ? (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
            {children}
          </KeyboardAvoidingView>
        ) : (
          children
        )}
      </Screen>
    </Modal>
  );
}

export function Sheet({
  visible,
  close,
  title,
  children,
}: React.PropsWithChildren<{
  visible: boolean;
  close: () => void;
  title: string;
}>) {
  const reduced = useReducedMotion();
  if (!visible) return null;
  return (
    <Modal visible transparent animationType={reduced ? "none" : "fade"} onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: color.scrim }}>
        <KeyboardAvoidingView
          behavior="padding"
          style={{
            flex: 1,
            justifyContent: "flex-end",
            padding: space.md,
          }}
        >
          <NativePressable
            accessible={false}
            onPress={close}
            style={{ position: "absolute", inset: 0 }}
          />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            accessibilityViewIsModal
            style={{ flexGrow: 0, backgroundColor: color.surface, borderRadius: radius.sheet }}
            contentContainerStyle={{ padding: space.lg, gap: space.md }}
          >
            <Text accessibilityRole="header" style={s.h}>
              {title}
            </Text>
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

export function PageTitle({ children }: React.PropsWithChildren) {
  return (
    <Text
      accessibilityRole="header"
      style={[
        s.title,
        {
          fontSize: size.display,
          textAlign: "center",
          paddingTop: space.xl,
          paddingBottom: space.group,
        },
      ]}
    >
      {children}
    </Text>
  );
}

export function Group({
  title,
  children,
  rows,
}: React.PropsWithChildren<{ title?: string; rows?: boolean }>) {
  return (
    <View style={[s.group, rows && { gap: 0, paddingVertical: space.sm }]}>
      {title && (
        <Text accessibilityRole="header" style={[s.h, rows && { paddingVertical: space.sm }]}>
          {title}
        </Text>
      )}
      {children}
    </View>
  );
}

export function Pressable({
  style,
  disabled,
  accessibilityState,
  ...props
}: React.ComponentProps<typeof NativePressable>) {
  return (
    <NativePressable
      accessibilityRole="button"
      {...props}
      disabled={disabled}
      accessibilityState={{
        ...accessibilityState,
        disabled: disabled ?? accessibilityState?.disabled,
      }}
      style={(state) => [
        { minHeight: target, minWidth: target, justifyContent: "center" },
        typeof style === "function" ? style(state) : style,
        state.pressed && { opacity: 0.62 },
      ]}
    />
  );
}

export function Segments({
  options,
  index,
  select,
}: {
  options: string[];
  index: number;
  select: (index: number) => void;
}) {
  return (
    <View
      style={[
        s.row,
        { backgroundColor: color.control, padding: space.xs, borderRadius: radius.pill, gap: 0 },
      ]}
    >
      {options.map((label, i) => (
        <Button
          key={label}
          segment
          compact
          selected={i === index}
          label={label}
          onPress={() => select(i)}
        />
      ))}
    </View>
  );
}

export function Progress({
  value,
  live,
  label,
}: {
  value: number;
  live?: boolean;
  label?: string;
}) {
  const percent = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View
      style={{
        height: 6,
        borderRadius: radius.pill,
        backgroundColor: live ? color.liveDivider : color.divider,
      }}
      accessible={!!label}
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
    >
      <View
        style={{
          height: 6,
          borderRadius: radius.pill,
          backgroundColor: live ? color.accent : blue,
          width: `${percent}%`,
        }}
      />
    </View>
  );
}

type IconName = React.ComponentProps<typeof Ionicons>["name"];
export function IconButton({
  icon,
  tone,
  disabled,
  ...props
}: Omit<React.ComponentProps<typeof Pressable>, "style" | "children"> & {
  accessibilityLabel: string;
  icon: IconName;
  tone?: "live" | "danger" | "muted";
}) {
  const live = tone === "live";
  const tint =
    disabled || tone === "muted"
      ? muted
      : live
        ? color.surface
        : tone === "danger"
          ? color.danger
          : blue;
  return (
    <Pressable
      {...props}
      disabled={disabled}
      style={[s.icon, live && { backgroundColor: color.liveControl }]}
    >
      <Ionicons accessible={false} name={icon} size={live ? 24 : 22} color={tint} />
    </Pressable>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "focus" | "soft" | "primary" | "danger" | "plain" | "live";
  highlight?: boolean;
  segment?: boolean;
  icon?: IconName;
  row?: boolean;
  selected?: boolean;
  hint?: string;
  compact?: boolean;
};
export function Button({
  label,
  onPress,
  disabled = false,
  tone = "soft",
  icon,
  row,
  segment,
  highlight,
  selected,
  hint,
  compact,
}: ButtonProps) {
  const [backgroundColor, foreground] = {
    primary: [blue, color.surface],
    soft: [color.control, ink],
    focus: [color.accent, color.live],
    danger: [color.dangerTint, color.danger],
    plain: ["transparent", blue],
    live: [color.liveControl, color.surface],
  }[tone];
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={hint ?? label}
      accessibilityState={{ selected }}
      disabled={disabled}
      style={[
        s.row,
        row
          ? {
              minHeight: 56,
              paddingVertical: space.sm,
              gap: space.md,
            }
          : {
              backgroundColor,
              borderRadius: radius.pill,
              paddingVertical: space.sm,
              paddingHorizontal: compact ? space.sm : space.page,
              flexShrink: 1,
              justifyContent: "center",
              minHeight: tone === "focus" && !compact ? 54 : target,
            },
        segment && { flex: 1, backgroundColor: selected ? color.surface : color.control },
        disabled && { opacity: 0.45 },
      ]}
    >
      {icon && (
        <Ionicons accessible={false} name={icon} size={22} color={row ? blue : foreground} />
      )}
      <Text
        style={
          row
            ? [
                s.text,
                { fontSize: size.item, flex: 1, color: tone === "danger" ? color.danger : ink },
              ]
            : [
                s.action,
                {
                  flexShrink: 1,
                  color: segment && selected ? blue : highlight ? color.accent : foreground,
                  fontSize: compact ? size.label : size.body,
                },
              ]
        }
      >
        {label}
      </Text>
      {row && <Ionicons accessible={false} name="chevron-forward" size={18} color={muted} />}
    </Pressable>
  );
}

export function Input({
  style,
  onFocus,
  onBlur,
  bare,
  ...props
}: React.ComponentProps<typeof NativeInput> & { bare?: boolean }) {
  const [focused, focus] = useState(false);
  return (
    <NativeInput
      placeholderTextColor={muted}
      cursorColor={blue}
      {...props}
      onFocus={(event) => {
        focus(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        focus(false);
        onBlur?.(event);
      }}
      style={[!bare && s.field, style, focused && !bare && { borderColor: blue, borderWidth: 2 }]}
    />
  );
}

export function Field({
  label,
  value,
  set,
  numeric,
  multi,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  numeric?: boolean;
  multi?: boolean;
}) {
  return (
    <View style={{ gap: space.xs, flexGrow: 1, flexShrink: 1, minWidth: 90 }}>
      <Text accessible={false} importantForAccessibility="no" style={[s.label, { color: muted }]}>
        {label}
      </Text>
      <Input
        accessibilityLabel={label}
        value={value}
        onChangeText={set}
        keyboardType={numeric ? "decimal-pad" : "default"}
        multiline={multi}
        autoCapitalize="none"
        style={multi && { minHeight: 96, textAlignVertical: "top" }}
      />
    </View>
  );
}

export function TabBar<T extends string>({
  tabs,
  icons,
  current,
  select,
}: {
  tabs: readonly T[];
  icons: Record<T, readonly [IconName, IconName]>;
  current: T;
  select: (tab: T) => void;
}) {
  return (
    <View
      accessibilityRole="tablist"
      style={[s.row, { backgroundColor: color.surface, padding: space.sm, gap: 0 }]}
    >
      {tabs.map((tab) => {
        const selected = current === tab;
        const tint = selected ? blue : muted;
        return (
          <Pressable
            key={tab}
            accessibilityLabel={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => select(tab)}
            style={{ flex: 1, alignItems: "center", gap: space.xs, paddingVertical: space.xs }}
          >
            <Ionicons
              accessible={false}
              name={icons[tab][selected ? 1 : 0]}
              size={24}
              color={tint}
            />
            <Text
              style={{ color: tint, fontWeight: selected ? "700" : "500", fontSize: size.caption }}
            >
              {tab}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
export { ReorderList } from "./ReorderList.tsx";
