import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { Button, Empty, IconButton, Loading } from "@/components/ui";
import { addMonth, longMonth } from "@/lib/months";
import type { useApp } from "@/lib/store";
import { colors, fonts, kit } from "@/lib/theme";

export type Money = ReturnType<typeof useApp>["money"];

/** Steps through months, up to the current one. `shown` is the month the server answered for: its date, not the phone's, decides. */
export function MonthBar({ month, shown, latest, onChange }: { month: string; shown: string; latest: string; onChange: (month: string) => void }) {
  return (
    <View style={s.bar}>
      <IconButton plain icon="chevron-left" label="Earlier month" onPress={() => onChange(addMonth(month, -1))} disabled={month <= "2000-01"} />
      <Text style={s.barLabel} numberOfLines={1} accessibilityLiveRegion="polite">{longMonth(shown)}</Text>
      <IconButton plain icon="chevron-right" label="Later month" onPress={() => onChange(addMonth(month, 1))} disabled={month >= latest} />
    </View>
  );
}

/** The same waiting and failed states for all three sections. */
export function Waiting({ failed, onRetry }: { failed: Error | null; onRetry: () => void }) {
  if (!failed) return <View style={{ paddingTop: 80 }}><Loading /></View>;
  return <Empty icon="wifi-off" text={failed.message || "Couldn't load this."} action={<Button small title="Try again" onPress={onRetry} />} />;
}

/** A name on the left, a figure on the right. */
export function Line({ label, detail, value, color, first = false }: { label: string; detail?: string; value: string; color?: string; first?: boolean }) {
  return (
    <View style={[s.line, !first && kit.divider]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.lineLabel}>{label}</Text>
        {detail ? <Text style={s.soft}>{detail}</Text> : null}
      </View>
      <Text style={[s.lineValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <Text style={[s.soft, { marginTop: 10, paddingHorizontal: 4 }]}>{children}</Text>;
}

export const deep = StyleSheet.create({
  soft: { fontSize: 14, lineHeight: 20, color: colors.deepInk, opacity: 0.9 },
  value: { fontFamily: fonts.display, fontSize: 40, letterSpacing: -1.5, color: "#ffffff", marginTop: 4, marginBottom: 4, fontVariant: ["tabular-nums"] },
});

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardEdge, borderRadius: 999, paddingHorizontal: 2, marginBottom: 12 },
  barLabel: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.ink, textAlign: "center" },
  line: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 },
  lineLabel: { fontSize: 15, fontWeight: "500", color: colors.ink },
  lineValue: { fontSize: 15, fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
  soft: { fontSize: 13, lineHeight: 19, color: colors.inkSoft },
});
