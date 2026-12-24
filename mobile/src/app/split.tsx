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
import { Button, Card, Chip, ChipRow, Empty, IconButton, Loading, ScreenHeader, SectionTitle } from "@/components/ui";
import { colors, kit } from "@/lib/theme";
import type { SplitData } from "@/lib/types";

export default function Split() {
  const api = bindApi();
  const { money } = useApp();
  const router = useRouter();
  const q = useQuery({ queryKey: qk.split(), queryFn: () => api<{ split: SplitData }>("/split") });
  const sd = q.data?.split;
  const people = sd ? [{ id: sd.meId, name: "You" }, ...sd.otherMembers] : [];
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";

  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [creditorId, setCreditorId] = useState("");
  const [debtorId, setDebtorId] = useState("");
  const [busy, setBusy] = useState(false);

  function openAdd() {
    if (!sd) return;
    setCreditorId(sd.meId);
    setDebtorId(sd.otherMembers[0]?.id ?? "");
    setAmount("");
    setNote("");
    setAdding(true);
  }
  async function addSplit() {
    const v = parseFloat(amount.replace(",", "."));
    if (!v || !creditorId || !debtorId || creditorId === debtorId) return;
    setBusy(true);
    try {
      await api("/split", { method: "POST", body: { amount: v, note: note.trim(), creditorId, debtorId } });
      setAdding(false);
      await q.refetch();
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
    }
  }
  async function settle(otherUserId: string) {
    await api("/split/settle", { method: "POST", body: { otherUserId } });
    await q.refetch();
  }
  async function remove(id: string) {
    await api(`/split/${id}`, { method: "DELETE" });
    await q.refetch();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Split" right={<IconButton icon="plus" label="Add a split" color={colors.green} onPress={openAdd} disabled={!sd || sd.otherMembers.length === 0} />} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => void q.refetch()} tintColor={colors.green} />}
      >
        {q.isLoading ? (
          <View style={{ paddingTop: 60 }}>
            <Loading />
          </View>
        ) : !sd || sd.otherMembers.length === 0 ? (
          <Empty icon="users" text="Invite someone in Sharing to split expenses together." action={<Button small title="Open Sharing" onPress={() => router.push("/members")} />} />
        ) : (
          <>
            {adding ? (
              <Card style={{ marginBottom: 18, gap: 12 }}>
                <TextInput style={s.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={colors.inkFaint} autoFocus />
                <TextInput style={s.input} value={note} onChangeText={setNote} placeholder="What for? (optional)" placeholderTextColor={colors.inkFaint} />
                <Text style={s.pickLabel}>Paid by</Text>
                <People people={people} value={creditorId} onChange={setCreditorId} />
                <Text style={s.pickLabel}>For</Text>
                <People people={people} value={debtorId} onChange={setDebtorId} />
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button title="Cancel" kind="outline" onPress={() => setAdding(false)} style={{ flex: 1 }} />
                  <Button title="Add split" onPress={addSplit} busy={busy} style={{ flex: 1.4 }} />
                </View>
              </Card>
            ) : null}

            <SectionTitle style={{ marginTop: 8 }}>Balances</SectionTitle>
            <Card style={{ padding: 0 }}>
              {sd.balances.length === 0 ? (
                <Text style={s.rowEmpty}>All settled up.</Text>
              ) : (
                sd.balances.map((b, i) => (
                  <View key={b.userId} style={[s.row, i > 0 && kit.divider]}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.name}>{b.name}</Text>
                      <Text style={[s.balText, { color: b.net > 0 ? colors.green : b.net < 0 ? colors.red : colors.inkSoft }]}>
                        {b.net > 0 ? `owes you ${money.money(b.net)}` : b.net < 0 ? `you owe ${money.money(-b.net)}` : "settled"}
                      </Text>
                    </View>
                    {b.net !== 0 ? (
                      <Button small kind="soft" title="Settle" onPress={() => settle(b.userId)} accessibilityLabel={`Settle up with ${b.name}`} />
                    ) : null}
                  </View>
                ))
              )}
            </Card>

            <SectionTitle>Splits</SectionTitle>
            <Card style={{ padding: 0 }}>
              {sd.splits.length === 0 ? (
                <Text style={s.rowEmpty}>No splits yet.</Text>
              ) : (
                sd.splits.map((sp, i) => (
                  <View key={sp.id} style={[s.row, i > 0 && kit.divider]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.name} numberOfLines={1}>
                        {sp.note || "Split"}
                      </Text>
                      <Text style={s.sub} numberOfLines={1}>
                        {nameOf(sp.debtorId)} → {nameOf(sp.creditorId)}
                      </Text>
                    </View>
                    <Text style={s.amount}>{money.money(sp.amount)}</Text>
                    <Pressable onPress={() => remove(sp.id)} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Delete ${sp.note || "split"}`} style={{ marginLeft: 6 }}>
                      <Feather name="trash-2" size={16} color={colors.inkFaint} />
                    </Pressable>
                  </View>
                ))
              )}
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function People({ people, value, onChange }: { people: { id: string; name: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <ChipRow>
      {people.map((p) => <Chip key={p.id} label={p.name} active={value === p.id} onPress={() => onChange(p.id)} />)}
    </ChipRow>
  );
}

const s = StyleSheet.create({
  input: kit.input,
  pickLabel: { fontSize: 14, fontWeight: "500", color: colors.ink },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10, paddingHorizontal: 16 },
  rowEmpty: { color: colors.inkSoft, fontSize: 15, padding: 18 },
  name: { fontSize: 16, fontWeight: "600", color: colors.ink },
  balText: { fontSize: 14, marginTop: 2, fontWeight: "500" },
  sub: { fontSize: 14, color: colors.inkSoft, marginTop: 2 },
  amount: { fontSize: 16, fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
});
