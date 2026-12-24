import { useEffect, useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { Redirect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Feather } from "@expo/vector-icons";
import { format, parseISO } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { qk } from "@/lib/query";
import { Button, Chip, ChipRow, FormHeader, Loading, Segmented } from "@/components/ui";
import { colors, kit, radius } from "@/lib/theme";

const FREQ = ["weekly", "monthly", "yearly"] as const;

export default function RecurringForm() {
  const api = bindApi();
  const { data, token, ready } = useApp();
  const router = useRouter();
  const qc = useQueryClient();
  const accounts = (data?.accounts ?? []).filter((a) => !a.archived);

  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [frequency, setFrequency] = useState<(typeof FREQ)[number]>("monthly");
  const [nextDate, setNextDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [showDate, setShowDate] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accountId && accounts[0]) setAccountId(accounts[0].id);
  }, [accounts, accountId]);

  const categories = useMemo(() => (data?.categories ?? []).filter((c) => c.kind === type), [data, type]);
  const dismiss = () => (router.canGoBack() ? router.back() : router.replace("/subscriptions"));

  if (!ready) return <Loading />;
  if (!token) return <Redirect href="/login" />;

  async function save() {
    const v = parseFloat(amount.replace(",", "."));
    if (!v || v <= 0) return setError("Enter an amount greater than 0.");
    if (!accountId) return setError("Pick an account.");
    setBusy(true);
    setError(null);
    try {
      await api("/recurring", {
        method: "POST",
        body: { type, amount: v, accountId, categoryId: categoryId || null, frequency, nextDate, note: note.trim(), tagIds },
      });
      await qc.invalidateQueries({ queryKey: qk.recurring() });
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.screen} edges={["top", "bottom"]}>
      <FormHeader title="New recurring" onCancel={dismiss} />

      <ScrollView contentContainerStyle={{ padding: 16, gap: 22 }} keyboardShouldPersistTaps="handled">
        <Segmented options={[{ value: "expense", label: "Expense" }, { value: "income", label: "Income" }]} value={type} onChange={(t) => { setType(t); setCategoryId(null); }} tones={{ expense: colors.red, income: colors.green }} />

        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 16 }}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Amount</Text>
            <TextInput style={s.amount} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.inkFaint} autoFocus />
          </View>
          <Pressable onPress={() => setShowDate((v) => !v)} style={s.dateBtn}>
            <Feather name="calendar" size={15} color={colors.inkSoft} />
            <Text style={s.dateText}>{format(parseISO(nextDate), "d MMM yyyy")}</Text>
          </Pressable>
        </View>
        {showDate ? (
          <DateTimePicker
            value={parseISO(nextDate)}
            mode="date"
            display={Platform.OS === "ios" ? "inline" : "default"}
            onChange={(_e, sel) => {
              if (Platform.OS !== "ios") setShowDate(false);
              if (sel) setNextDate(format(sel, "yyyy-MM-dd"));
            }}
          />
        ) : null}

        <View>
          <Text style={s.label}>Frequency</Text>
          <Segmented options={FREQ.map((f) => ({ value: f, label: f[0].toUpperCase() + f.slice(1) }))} value={frequency} onChange={setFrequency} />
        </View>

        <View>
          <Text style={s.label}>Account</Text>
          <ChipRow>
            {accounts.map((a) => <Chip key={a.id} label={a.name} color={a.color} active={accountId === a.id} onPress={() => setAccountId(a.id)} />)}
          </ChipRow>
        </View>

        <View>
          <Text style={s.label}>Category</Text>
          <ChipRow>
            <Chip label="None" color={colors.inkSoft} active={!categoryId} onPress={() => setCategoryId(null)} />
            {categories.map((c) => <Chip key={c.id} label={c.name} color={c.color} active={categoryId === c.id} onPress={() => setCategoryId(c.id)} />)}
          </ChipRow>
        </View>

        {data?.tags.length ? (
          <View>
            <Text style={s.label}>Tags <Text style={s.optional}>(optional)</Text></Text>
            <ChipRow>
              {data.tags.map((tag) => {
                const selected = tagIds.includes(tag.id);
                return <Chip key={tag.id} role="checkbox" label={`${selected ? "✓ " : ""}${tag.name}`} color={tag.color} active={selected}
                  onPress={() => setTagIds((current) => selected ? current.filter((id) => id !== tag.id) : [...current, tag.id])} />;
              })}
            </ChipRow>
            <Text style={s.tagHint}>Future automatic payments inherit these tags.</Text>
          </View>
        ) : null}

        <View>
          <Text style={s.label}>Note</Text>
          <TextInput style={s.input} value={note} onChangeText={setNote} placeholder="e.g. Netflix" placeholderTextColor={colors.inkFaint} />
        </View>

        {error ? <Text style={s.error}>{error}</Text> : null}
      </ScrollView>

      <View style={s.footer}>
        <Button title="Add recurring" onPress={save} busy={busy} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  label: kit.label,
  amount: { fontSize: 40, fontWeight: "600", color: colors.ink, paddingVertical: 2, letterSpacing: -1.2, fontVariant: ["tabular-nums"] },
  dateBtn: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 16 },
  dateText: { fontSize: 14, fontWeight: "600", color: colors.ink },
  optional: { fontWeight: "400", color: colors.inkSoft },
  tagHint: { color: colors.inkSoft, fontSize: 13, marginTop: 8 },
  input: kit.input,
  error: { color: colors.red, fontSize: 14 },
  footer: { paddingHorizontal: 16, paddingVertical: 12 },
});
