import React from "react";
import { Pressable, Text, TextInput, View, StyleSheet } from "react-native";
export const blue = "#193EB1",
  ink = "#101E40",
  muted = "#526280",
  ice = "#E6ECFA",
  gold = "#FFBD49";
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
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor:
          tone === "focus"
            ? "#ffcf38"
            : tone === "primary"
              ? blue
              : tone === "gold"
                ? gold
                : tone === "danger"
                  ? "#FFE5E1"
                  : ice,
        minHeight: 48,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: tone === "focus" ? 30 : 14,
        justifyContent: "center",
        alignItems: "center",
        opacity: disabled ? 0.5 : pressed ? 0.72 : 1,
      })}
    >
      <Text
        style={{
          color:
            tone === "primary" ? "white" : tone === "danger" ? "#94221F" : ink,
          fontSize: 16,
          fontWeight: "800",
        }}
      >
        {label}
      </Text>
    </Pressable>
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
      <Text style={s.sub}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={set}
        keyboardType={numeric ? "decimal-pad" : "default"}
        multiline={multi}
        secureTextEntry={secret}
        autoCapitalize="none"
        style={[s.field, multi && { minHeight: 90, textAlignVertical: "top" }]}
      />
    </View>
  );
}
