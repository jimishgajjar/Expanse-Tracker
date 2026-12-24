import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { ChipRow, IconButton } from "@/components/ui";
import { usePeriod } from "@/lib/period";
import { RANGE_LABELS, RANGE_TYPES, canNavigate } from "@/lib/dates";
import { colors } from "@/lib/theme";

export function PeriodBar() {
  const { range, label, setRange, prev, next } = usePeriod();
  const navigable = canNavigate(range);

  return (
    <View style={{ gap: 10 }}>
      <View style={s.nav}>
        <IconButton plain icon="chevron-left" label="Earlier" onPress={prev} disabled={!navigable} />
        <Text style={s.navLabel} numberOfLines={1}>{label}</Text>
        <IconButton plain icon="chevron-right" label="Later" onPress={next} disabled={!navigable} />
      </View>
      <ChipRow>
        {RANGE_TYPES.map((rt) => (
          <Pressable key={rt} onPress={() => setRange(rt)} accessibilityRole="button" accessibilityState={{ selected: range === rt }}
            style={[s.range, range === rt && { backgroundColor: colors.greenSoft }]}>
            <Text style={[s.rangeText, range === rt && { color: colors.mintInk }]}>{RANGE_LABELS[rt]}</Text>
          </Pressable>
        ))}
      </ChipRow>
    </View>
  );
}

const s = StyleSheet.create({
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardEdge, borderRadius: 999, paddingHorizontal: 2 },
  navLabel: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.ink, textAlign: "center" },
  range: { minHeight: 40, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center" },
  rangeText: { fontSize: 14, fontWeight: "600", color: colors.inkSoft },
});
