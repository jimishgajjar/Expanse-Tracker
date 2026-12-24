import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { Card, DeepPanel, Empty, IconButton, Loading, ScreenHeader } from "@/components/ui";
import { LucideIcon } from "@/lib/icons";
import { TxRow } from "@/components/tx-row";
import { formatDay } from "@/lib/format";
import { colors, fonts, kit } from "@/lib/theme";
import type { Transaction } from "@/lib/types";

export default function CategoryDetail() {
  const api = bindApi();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, money } = useApp();
  const router = useRouter();
  const cat = data?.categories.find((c) => c.id === id);

  const q = useQuery({
    queryKey: ["cat-tx", id],
    queryFn: () => api<{ transactions: Transaction[] }>(`/categories/${id}/transactions`),
    enabled: !!id,
  });
  const txns = q.data?.transactions ?? [];

  const { total, groups } = useMemo(() => {
    const total = txns.reduce((sum, t) => sum + (t.type === "income" ? t.amount : -t.amount), 0);
    const byDay = new Map<string, Transaction[]>();
    for (const t of txns) {
      const arr = byDay.get(t.date) ?? [];
      arr.push(t);
      byDay.set(t.date, arr);
    }
    return { total, groups: [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)) };
  }, [txns]);

  if (!data) return <Loading />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title={cat?.name ?? "Category"} right={<IconButton icon="edit-2" label="Edit category" onPress={() => router.push(`/category-form?id=${id}`)} />} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <DeepPanel style={{ marginBottom: 22 }}>
          <View style={[s.icon, { marginBottom: 14 }]}><LucideIcon name={cat?.icon} size={22} color="#ffffff" /></View>
          <Text style={s.soft}>Net across {txns.length} {txns.length === 1 ? "transaction" : "transactions"}</Text>
          <Text style={[s.balance, { marginTop: 4 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{money.signed(total)}</Text>
        </DeepPanel>

        {q.isLoading ? (
          <View style={{ paddingTop: 40 }}>
            <Loading />
          </View>
        ) : groups.length === 0 ? (
          <Empty icon="tag" text="No transactions in this category." />
        ) : (
          groups.map(([day, list]) => (
            <View key={day} style={{ marginBottom: 18 }}>
              <Text style={s.day}>{formatDay(day)}</Text>
              <Card style={{ padding: 0 }}>
                {list.map((t, i) => (
                  <View key={t.id} style={i > 0 ? kit.divider : undefined}>
                    <TxRow tx={t} fmt={money} />
                  </View>
                ))}
              </Card>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  soft: { fontSize: 14, color: colors.deepInk, opacity: 0.85 },
  balance: { fontFamily: fonts.display, fontSize: 42, letterSpacing: -1.6, color: "#ffffff", marginTop: 14, fontVariant: ["tabular-nums"] },
  day: { fontSize: 14, fontWeight: "600", color: colors.ink, marginBottom: 8, paddingHorizontal: 4 },
});
