import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { qk } from "@/lib/query";
import { Button, Card, Empty, IconButton, Loading, Progress, ScreenHeader } from "@/components/ui";
import { colors, kit, readable } from "@/lib/theme";
import type { Goal } from "@/lib/types";

export default function Goals() {
  const api = bindApi();
  const { money } = useApp();
  const router = useRouter();
  const q = useQuery({ queryKey: qk.goals(), queryFn: () => api<{ goals: Goal[] }>("/goals") });
  const goals = q.data?.goals ?? [];
  const [openId, setOpenId] = useState<string | null>(null);
  const [amt, setAmt] = useState("");
  const [busy, setBusy] = useState(false);

  async function contribute(id: string) {
    const v = parseFloat(amt.replace(",", "."));
    if (!v) return;
    setBusy(true);
    try {
      await api(`/goals/${id}/contribute`, { method: "POST", body: { amount: v } });
      setOpenId(null);
      setAmt("");
      await q.refetch();
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    await api(`/goals/${id}`, { method: "DELETE" });
    await q.refetch();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Savings goals" right={<IconButton icon="plus" label="Add a goal" color={colors.green} onPress={() => router.push("/goal-form")} />} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => void q.refetch()} tintColor={colors.green} />}
      >
        {q.isLoading ? (
          <View style={{ paddingTop: 60 }}>
            <Loading />
          </View>
        ) : goals.length === 0 ? (
          <Empty icon="target" text="No goals yet. Set an amount to save toward and watch it fill." action={<Button small title="Add a goal" onPress={() => router.push("/goal-form")} />} />
        ) : (
          goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;
            return (
              <Card key={g.id} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={s.name}>{g.name}</Text>
                  <Pressable onPress={() => remove(g.id)} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Delete ${g.name}`}>
                    <Feather name="trash-2" size={16} color={colors.inkFaint} />
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                  <Text style={[s.saved, { color: readable(g.color) }]}>{money.money(g.savedAmount)}</Text>
                  <Text style={s.target}>
                    of {money.money(g.targetAmount)} · {pct}%
                  </Text>
                </View>
                <View style={{ marginTop: 14 }}><Progress percent={pct} color={g.color} label={`${g.name}, saved so far`} /></View>
                {openId === g.id ? (
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
                    <TextInput
                      style={s.input}
                      value={amt}
                      onChangeText={setAmt}
                      keyboardType="decimal-pad"
                      placeholder="Amount"
                      placeholderTextColor={colors.inkFaint}
                      autoFocus
                    />
                    <Button small title="Add" onPress={() => contribute(g.id)} busy={busy} style={{ minWidth: 84 }} />
                  </View>
                ) : (
                  <Button small kind="soft" icon="plus" title="Add money" onPress={() => { setOpenId(g.id); setAmt(""); }} style={{ marginTop: 16, alignSelf: "flex-start" }} />
                )}
              </Card>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  name: { flex: 1, fontSize: 18, fontWeight: "600", letterSpacing: -0.3, color: colors.ink },
  saved: { fontSize: 26, fontWeight: "600", letterSpacing: -0.8, fontVariant: ["tabular-nums"] },
  target: { fontSize: 14, color: colors.inkSoft },
  input: { ...kit.input, flex: 1, minWidth: 0 },
});
