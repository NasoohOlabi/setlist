import React from "react";
import { View, StyleSheet } from "react-native";
import { Button as PaperButton, MD3LightTheme, TextInput } from "react-native-paper";
export const blue = "#193EB1",
  ink = "#101E40",
  muted = "#526280",
  ice = "#E6ECFA",
  gold = "#FFBD49";
export const theme = {
  ...MD3LightTheme,
  roundness: 6,
  colors: {
    ...MD3LightTheme.colors,
    primary: blue,
    onPrimary: "white",
    background: "#F4F7FF",
    surface: "white",
    onSurface: ink,
    onSurfaceVariant: muted,
    secondaryContainer: ice,
    onSecondaryContainer: ink,
    tertiaryContainer: gold,
    onTertiaryContainer: ink,
    errorContainer: "#FFE5E1",
    onErrorContainer: "#94221F",
  },
};
export const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 32, fontWeight: "900", color: ink, letterSpacing: -1 },
  h: { fontSize: 20, fontWeight: "800", color: ink },
  text: { fontSize: 16, lineHeight: 23, color: ink },
  sub: { fontSize: 15, lineHeight: 21, color: muted },
  stack: { gap: 14 },
  block: {
    borderBottomWidth: 1,
    borderColor: "#D6DEEE",
    paddingVertical: 14,
    gap: 8,
  },
  field: {
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#C7D1E6",
    padding: 12,
    fontSize: 17,
    color: ink,
    minHeight: 50,
  },
  hero: { backgroundColor: blue, padding: 20, borderRadius: 24, gap: 18 },
  big: {
    color: "white",
    fontSize: 52,
    fontWeight: "900",
    letterSpacing: -2,
    fontVariant: ["tabular-nums"],
  },
  white: { color: "white", fontSize: 17, fontWeight: "700" },
});
export function Button({
  label,
  onPress,
  tone = "soft",
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  tone?: "focus" | "soft" | "primary" | "gold" | "danger";
  disabled?: boolean;
}) {
  const colors = theme.colors;
  const [background, foreground] = {
    primary: [colors.primary, colors.onPrimary],
    soft: [colors.secondaryContainer, colors.onSecondaryContainer],
    gold: [colors.tertiaryContainer, colors.onTertiaryContainer],
    focus: ["#ffcf38", ink],
    danger: [colors.errorContainer, colors.onErrorContainer],
  }[tone];
  return (
    <PaperButton
      mode="contained"
      buttonColor={background}
      textColor={foreground}
      disabled={disabled}
      onPress={onPress}
      contentStyle={{ minHeight: tone === "focus" ? 56 : 48 }}
      labelStyle={{ fontSize: 16, fontWeight: "700", marginHorizontal: 14 }}
    >
      {label}
    </PaperButton>
  );
}
export function Field({
  label,
  value,
  set,
  numeric = false,
  multi = false,
  secret = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  numeric?: boolean;
  multi?: boolean;
  secret?: boolean;
}) {
  return (
    <View style={{ gap: 5, flexGrow: 1, flexShrink: 1, minWidth: 95 }}>
      <TextInput
        mode="outlined"
        label={label}
        accessibilityLabel={label}
        value={value}
        onChangeText={set}
        keyboardType={numeric ? "decimal-pad" : "default"}
        multiline={multi}
        secureTextEntry={secret}
        autoCapitalize="none"
        style={{ backgroundColor: "white", minHeight: multi ? 100 : 56 }}
      />
    </View>
  );
}
