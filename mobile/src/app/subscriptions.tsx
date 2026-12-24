import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { qk } from "@/lib/query";
import { Button, Card, Empty, IconBubble, IconButton, Loading, Pill, ScreenHeader } from "@/components/ui";
import { colors, kit } from "@/lib/theme";
import type { Recurring } from "@/lib/types";

export default function Subscriptions() {
  const api = bindApi();
  const { data, money } = useApp();
  const router = useRouter();
  const q = useQuery({ queryKey: qk.recurring(), queryFn: () => api<{ recurring: Recurring[] }>("/recurring") });
  const items = q.data?.recurring ?? [];

  async function remove(id: string) {
    await api(`/recurring/${id}`, { method: "DELETE" });
    await q.refetch();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Subscriptions & bills" right={<IconButton icon="plus" label="Add a subscription or bill" color={colors.green} onPress={() => router.push("/recurring-form")} />} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => void q.refetch()} tintColor={colors.green} />}
      >
        {q.isLoading ? (
          <View style={{ paddingTop: 60 }}>
            <Loading />
          </View>
        ) : items.length === 0 ? (
          <Empty icon="repeat" text="No recurring items yet. Add a subscription or bill to see when it is due." action={<Button small title="Add one" onPress={() => router.push("/recurring-form")} />} />
        ) : (
          <Card style={{ padding: 0 }}>
            {items.map((r, i) => {
              const cat = data?.categories.find((c) => c.id === r.categoryId);
              const acc = data?.accounts.find((a) => a.id === r.accountId);
              const color = cat?.color ?? acc?.color ?? colors.inkSoft;
              const title = r.note || cat?.name || (r.type === "income" ? "Income" : "Expense");
              // The schedule gets its own full-width line so "next <date>" is never
              // truncated away, plus a countdown that warms up as the charge nears.
              const daysUntil = differenceInCalendarDays(parseISO(r.nextDate), new Date());
              const due =
                daysUntil < 0
                  ? { label: "overdue", color: colors.red }
                  : daysUntil === 0
                    ? { label: "due today", color: colors.yellow }
                    : daysUntil === 1
                      ? { label: "due tomorrow", color: colors.yellow }
                      : { label: `in ${daysUntil} days`, color: colors.inkFaint };
              return (
                <View key={r.id} style={[s.row, i > 0 && kit.divider]}>
                  <View style={s.rowTop}>
                    <IconBubble icon={cat?.icon ?? acc?.icon} color={color} size={42} />
                    <Text style={[s.rowTitle, { flex: 1, minWidth: 0 }]} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={[s.amount, { color: r.type === "income" ? colors.green : colors.ink }]}>
                      {money.signed(r.type === "income" ? r.amount : -r.amount)}
                    </Text>
                    <Pressable onPress={() => remove(r.id)} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Delete ${title}`} style={{ marginLeft: 6 }}>
                      <Feather name="trash-2" size={16} color={colors.inkFaint} />
                    </Pressable>
                  </View>
                  <View style={s.rowMeta}>
                    <Text style={[s.rowSub, { flex: 1, minWidth: 0 }]} numberOfLines={1}>
                      {r.frequency[0].toUpperCase() + r.frequency.slice(1)} · next <Text style={s.rowSubStrong}>{format(parseISO(r.nextDate), "EEE, d MMM")}</Text>
                      {acc ? ` · ${acc.name}` : ""}
                    </Text>
                    <Text style={[s.rowSub, { color: due.color, fontWeight: daysUntil <= 1 ? "600" : "400" }]}>{due.label}</Text>
                  </View>
                  {r.tags?.length ? (
                    <View style={s.tags}>
                      {r.tags.map((tag) => <Pill key={tag.id} label={tag.name} color={tag.color} />)}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  row: { paddingVertical: 14, paddingHorizontal: 14, gap: 8 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowMeta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  rowTitle: { fontSize: 16, fontWeight: "600", color: colors.ink },
  rowSub: { fontSize: 14, color: colors.inkSoft },
  rowSubStrong: { color: colors.ink, fontWeight: "600" },
  amount: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
});
