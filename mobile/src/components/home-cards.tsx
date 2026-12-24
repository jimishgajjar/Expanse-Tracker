import { Dimensions, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useRouter } from "expo-router";
import { owedWord, shortDay, useCards } from "@/lib/cards";
import { CardFace } from "@/components/card-face";
import { Button, Card, SectionTitle, TextLink } from "@/components/ui";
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
      <SectionTitle action={<TextLink title="Manage" onPress={() => router.push("/cards")} />}>
        Credit cards{cards ? <Text style={s.owedAll}>  {money.money(owed)} owed</Text> : null}
      </SectionTitle>
      {!cards ? (
        <Pressable onPress={() => void q.refetch()} style={s.message}>
          <Text style={{ color: q.error ? colors.red : colors.inkSoft, fontSize: 13 }}>{q.error ? "Couldn't load your cards. Tap to try again." : "Loading your cards…"}</Text>
        </Pressable>
      ) : (
        // One full-width tile per card, like the account rows above. Tapping the card opens its activity.
        cards.map((c) => {
          const st = c.status;
          return (
            <Card key={c.id} style={s.tile}>
              <View style={s.body}>
                <Pressable onPress={() => router.push(`/account/${c.id}`)} accessibilityRole="link" accessibilityLabel={`See activity on ${c.name}`} style={s.face}>
                  <CardFace name={c.name} last4={c.last4} holder={c.holder} look={c.look} small />
                </Pressable>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={s.label}>{owedWord(c.owed)}</Text>
                  <Text style={[s.owed, c.owed > 0 && { color: colors.red }]} numberOfLines={1} adjustsFontSizeToFit>{money.money(Math.abs(c.owed))}</Text>
                  <View style={[s.row, { marginTop: 3 }]}>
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
              </View>
              {canEdit ? (
                <View style={s.actions}>
                  <Button small kind="soft" icon="credit-card" title="Pay" onPress={() => router.push(`/card-pay?id=${c.id}`)} accessibilityLabel={`Pay ${c.name}`} style={{ flex: 1 }} />
                  <Button small kind="outline" icon="plus" title="Purchase" onPress={() => router.push(`/add?account=${c.id}`)} accessibilityLabel={`Add a purchase on ${c.name}`} style={{ flex: 1 }} />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </View>
  );
}

const s = StyleSheet.create({
  owedAll: { fontSize: 14, fontWeight: "400", color: colors.inkSoft, fontVariant: ["tabular-nums"] },
  message: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16 },
  tile: { marginBottom: 10 },
  body: { flexDirection: "row", alignItems: "center", gap: 14 },
  // Narrow phones need the room for the amounts.
  face: { width: Dimensions.get("window").width < 360 ? 128 : 150 },
  label: { fontSize: 13, color: colors.inkSoft, textTransform: "capitalize" },
  owed: { fontSize: 20, fontWeight: "600", letterSpacing: -0.4, color: colors.ink, fontVariant: ["tabular-nums"] },
  soft: { fontSize: 13, fontWeight: "400", color: colors.inkSoft },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 10 },
  value: { fontSize: 13, fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
  unset: { fontWeight: "400", color: colors.inkSoft },
  actions: { flexDirection: "row", gap: 8, marginTop: 14 },
});
