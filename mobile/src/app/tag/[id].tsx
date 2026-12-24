import { useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { Card, DeepPanel, Empty, IconButton, Loading, ScreenHeader } from "@/components/ui";
import { TxRow } from "@/components/tx-row";
import { formatDay } from "@/lib/format";
import { tapSuccess } from "@/lib/haptics";
import { colors, fonts, kit } from "@/lib/theme";
import type { Transaction } from "@/lib/types";

export default function TagDetail() {
  const api = bindApi();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, money, reload } = useApp();
  const router = useRouter();
  const tag = data?.tags.find((t) => t.id === id);

  const q = useQuery({
    queryKey: ["tag-tx", id],
    queryFn: () => api<{ transactions: Transaction[] }>(`/tags/${id}/transactions`),
    enabled: !!id,
  });
  const txns = q.data?.transactions ?? [];

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag?.name ?? "");
  const [busy, setBusy] = useState(false);

  async function rename() {
    const next = name.trim();
    if (!next || next === tag?.name) {
      setEditing(false);
      return;
    }
    setBusy(true);
    try {
      await api(`/tags/${id}`, { method: "PATCH", body: { name: next } });
      tapSuccess();
      setEditing(false);
      await reload();
      q.refetch();
    } catch (e) {
      Alert.alert("Couldn't rename", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete() {
    Alert.alert("Delete tag?", `"${tag?.name}" will be removed from its transactions. The transactions are kept.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await api(`/tags/${id}`, { method: "DELETE" });
            await reload();
            router.back();
          } catch {
            /* ignore */
          }
        },
      },
    ]);
  }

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
      <ScreenHeader title={tag?.name ?? "Tag"} right={<>
        <IconButton icon="edit-2" label="Rename tag" onPress={() => { setName(tag?.name ?? ""); setEditing(true); }} />
        <IconButton icon="trash-2" label="Delete tag" color={colors.red} onPress={confirmDelete} />
      </>} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {editing ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 }}>
            <TextInput value={name} onChangeText={setName} autoFocus maxLength={40} style={s.input} onSubmitEditing={rename} returnKeyType="done" placeholder="Tag name" placeholderTextColor={colors.inkFaint} />
            <IconButton icon="check" label="Save name" color={colors.green} onPress={rename} disabled={busy} />
            <IconButton icon="x" label="Cancel" onPress={() => { setEditing(false); setName(tag?.name ?? ""); }} />
          </View>
        ) : null}

        <DeepPanel style={{ marginBottom: 22 }}>
          <Text style={s.soft}>Net across {txns.length} {txns.length === 1 ? "transaction" : "transactions"}</Text>
          <Text style={[s.balance, { marginTop: 4 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{money.signed(total)}</Text>
        </DeepPanel>

        {q.isLoading ? (
          <View style={{ paddingTop: 40 }}>
            <Loading />
          </View>
        ) : groups.length === 0 ? (
          <Empty icon="tag" text="No transactions with this tag." />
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
  soft: { fontSize: 14, color: colors.deepInk, opacity: 0.85 },
  balance: { fontFamily: fonts.display, fontSize: 42, letterSpacing: -1.6, color: "#ffffff", marginTop: 14, fontVariant: ["tabular-nums"] },
  input: { ...kit.input, flex: 1, minWidth: 0 },
  day: { fontSize: 14, fontWeight: "600", color: colors.ink, marginBottom: 8, paddingHorizontal: 4 },
});
