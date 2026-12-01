import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { owedWord, shortDay, useCards } from "@/lib/cards";
import { CardFace } from "@/components/card-face";
import { colors, radius } from "@/lib/theme";

type Money = { money: (n: number) => string };

/** The household's credit cards on Home, after the accounts. Shows nothing until there is a card. */
export function HomeCards({ any, canEdit, money }: { any: boolean; canEdit: boolean; money: Money }) {
  const router = useRouter();
  const q = useCards(any);
  if (!any) return null;
  const cards = q.data?.cards;
  const owed = cards?.reduce((t, c) => t + Math.max(0, c.owed), 0) ?? 0;
  return (
    <View>
      <View style={s.head}>
        <Text style={s.title} accessibilityRole="header">Credit cards{cards ? <Text style={s.owedAll}>  {money.money(owed)} owed</Text> : null}</Text>
        <Pressable onPress={() => router.push("/cards")} hitSlop={8} accessibilityRole="link"><Text style={s.link}>Manage</Text></Pressable>
      </View>
      {!cards ? (
        <Pressable onPress={() => void q.refetch()} style={s.message}>
          <Text style={{ color: q.error ? colors.red : colors.inkSoft, fontSize: 13 }}>{q.error ? "Couldn't load your cards. Tap to try again." : "Loading your cards…"}</Text>
        </Pressable>
      ) : (
        // Cards slide sideways like cards in a wallet.
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
          {cards.map((c) => {
            const st = c.status;
            return (
              <View key={c.id} style={[s.tile, cards.length === 1 && { width: 300 }]}>
                <Pressable onPress={() => router.push(`/cards?card=${c.id}`)} accessibilityRole="link" accessibilityLabel={`Open ${c.name}`} style={{ margin: 10, marginBottom: 0 }}>
                  <CardFace name={c.name} last4={c.last4} holder={c.holder} look={c.look} small />
                </Pressable>
                <View style={{ paddingHorizontal: 13, paddingTop: 10, paddingBottom: 9, gap: 4 }}>
                  <Text style={s.owed}>{money.money(c.owed)}<Text style={s.soft}>  {owedWord(c.owed)}</Text></Text>
                  <View style={s.row}>
                    <Text style={s.soft}>{st.remaining && st.due ? `${st.overdue ? "Was due" : "Due"} ${shortDay(st.due)}` : st.remaining === 0 ? "Last bill" : "Due"}</Text>
                    <Text style={[s.value, st.overdue && { color: colors.red }, st.remaining === null && s.unset]}>
                      {st.remaining === null ? (st.close ? "Enter bill" : "Not set") : st.remaining === 0 ? "Paid" : money.money(st.remaining)}
                    </Text>
                  </View>
                  <View style={s.row}>
                    <Text style={s.soft}>Available</Text>
                    <Text style={[s.value, (st.used ?? 0) >= 80 && { color: colors.red }, st.available === null && s.unset]}>
                      {st.available === null ? "Not set" : money.money(Math.max(0, st.available))}
                    </Text>
                  </View>
                </View>
                {canEdit ? (
                  <View style={s.actions}>
                    <Pressable style={s.action} onPress={() => router.push(`/card-pay?id=${c.id}`)} accessibilityRole="button" accessibilityLabel={`Pay ${c.name}`}><Text style={s.link}>Pay</Text></Pressable>
                    <Pressable style={[s.action, { borderLeftWidth: 1, borderLeftColor: colors.border }]} onPress={() => router.push(`/add?account=${c.id}`)} accessibilityRole="button" accessibilityLabel={`Add a purchase on ${c.name}`}><Text style={s.link}>Purchase</Text></Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20, marginBottom: 10 },
  title: { fontSize: 12, fontWeight: "700", color: colors.inkSoft, textTransform: "uppercase", letterSpacing: 0.6 },
  owedAll: { fontWeight: "500", textTransform: "none", letterSpacing: 0, fontVariant: ["tabular-nums"] },
  link: { color: colors.green, fontSize: 13, fontWeight: "600" },
  message: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 14 },
  tile: { width: 236, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: "hidden" },
  owed: { fontSize: 17, fontWeight: "700", color: colors.ink, fontVariant: ["tabular-nums"] },
  soft: { fontSize: 12, fontWeight: "400", color: colors.inkSoft },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  value: { fontSize: 12, fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
  unset: { fontWeight: "400", color: colors.inkSoft },
  actions: { flexDirection: "row", borderTopWidth: 1, borderTopColor: colors.border },
  action: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
});
