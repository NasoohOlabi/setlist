import { StyleSheet } from "react-native";
import tokens from "./tokens.json" with { type: "json" };

export const { color, radius, space, size, target } = tokens;
export const { ink, muted, primary: blue, tint: ice } = color;

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  page: { paddingHorizontal: space.page, paddingBottom: space.xl, gap: space.page },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingVertical: space.sm,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  wrap: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.sm },
  stack: { gap: space.page },
  group: {
    backgroundColor: color.surface,
    borderRadius: radius.group,
    padding: space.group,
    gap: space.md,
  },
  block: {
    backgroundColor: color.surface,
    borderRadius: radius.group,
    padding: space.page,
    gap: space.sm,
  },
  title: {
    fontSize: size.title,
    fontWeight: "700",
    color: ink,
    letterSpacing: -0.6,
    flexShrink: 1,
  },
  h: { fontSize: size.heading, fontWeight: "700", color: ink, flexShrink: 1 },
  item: { fontSize: size.item, fontWeight: "600", color: ink },
  text: { fontSize: size.body, lineHeight: 23, color: ink },
  sub: { fontSize: size.secondary, lineHeight: 21, color: muted },
  label: { fontSize: size.label, fontWeight: "600", color: blue },
  meta: { fontSize: size.caption, lineHeight: 18, color: muted },
  action: { fontSize: size.body, fontWeight: "600", color: blue, textAlign: "center" },
  icon: {
    minWidth: target,
    minHeight: target,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  field: {
    backgroundColor: color.surface,
    borderRadius: radius.small,
    borderWidth: 1,
    borderColor: color.outline,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontSize: size.item,
    color: ink,
    minHeight: target,
  },
  hero: {
    backgroundColor: color.live,
    padding: space.page,
    borderRadius: radius.group,
    gap: space.md,
  },
  big: {
    color: color.accent,
    fontSize: size.timer,
    fontWeight: "700",
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
  },
  white: { color: color.surface, fontSize: size.item, fontWeight: "600", flexShrink: 1 },
  liveTitle: { color: color.surface, fontSize: size.section, fontWeight: "700" },
  number: { fontSize: size.title, fontWeight: "700", fontVariant: ["tabular-nums"], color: ink },
  media: { backgroundColor: color.live, borderRadius: radius.medium, overflow: "hidden" },
});
