import { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Feather } from "@expo/vector-icons";
import { format, parseISO } from "date-fns";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { qk } from "@/lib/query";
import { EmiFields, type EmiValues } from "@/components/emi-plan";
import { Choice } from "@/components/form";
import type { Recurring } from "@/lib/types";
import { Button, Chip, ChipRow, FormHeader, Loading, Segmented } from "@/components/ui";
import { colors, kit, radius } from "@/lib/theme";

const FREQ = ["weekly", "monthly", "yearly"] as const;

const KINDS = [{ value: "subscription", label: "Subscription" }, { value: "bill", label: "Bill" }, { value: "emi", label: "EMI or instalment" }, { value: "other", label: "Other" }];

/** Add a subscription, bill or instalment, or change one. */
export default function RecurringForm() {
  const api = bindApi();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { token, ready } = useApp();
  const q = useQuery({ queryKey: qk.recurring(), queryFn: () => api<{ recurring: Recurring[] }>("/recurring"), enabled: !!id && !!token });
  if (!ready || (id && token && q.isLoading)) return <Loading />;
  if (!token) return <Redirect href="/login" />;
  const editing = id ? q.data?.recurring.find((r) => r.id === id) : undefined;
  if (id && !editing) return <Redirect href="/subscriptions" />;
  return <Form key={id ?? "new"} editing={editing} />;
}

function Form({ editing }: { editing?: Recurring }) {
  const api = bindApi();
  const { data, money } = useApp();
  const router = useRouter();
  const qc = useQueryClient();
  const accounts = (data?.accounts ?? []).filter((a) => !a.archived);

  const [type, setType] = useState<"expense" | "income">(editing?.type ?? "expense");
  const [kind, setKind] = useState(editing?.commitmentType ?? "subscription");
  const text = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  const [emi, setEmi] = useState<EmiValues>({ principal: text(editing?.principal), rate: text(editing?.interestRate), count: text(editing?.maxOccurrences), paid: editing ? String(editing.occurrenceCount) : "" });
  // The payment worked out from the plan, used until one is typed.
  const [worked, setWorked] = useState<number | null>(null);
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [chosenAccount, setAccountId] = useState(editing?.accountId ?? "");
  const accountId = chosenAccount || accounts[0]?.id || "";
  const [categoryId, setCategoryId] = useState<string | null>(editing?.categoryId ?? null);
  const [tagIds, setTagIds] = useState<string[]>(editing?.tags?.map((t) => t.id) ?? []);
  const [frequency, setFrequency] = useState<(typeof FREQ)[number]>((editing?.frequency as (typeof FREQ)[number]) ?? "monthly");
  const [nextDate, setNextDate] = useState(editing?.nextDate ?? format(new Date(), "yyyy-MM-dd"));
  const [showDate, setShowDate] = useState(false);
  const [note, setNote] = useState(editing?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(() => (data?.categories ?? []).filter((c) => c.kind === type), [data, type]);
  const dismiss = () => (router.canGoBack() ? router.back() : router.replace("/subscriptions"));

  const isEmi = type === "expense" && kind === "emi";
  const number = (t: string) => (t.trim() ? Number(t.replace(",", ".")) : null);
  function changePlan(patch: Partial<EmiValues>) {
    setEmi((now) => ({ ...now, ...patch }));
    // The old answer must not be saved with new numbers.
    if (!("paid" in patch)) setWorked(null);
  }

  async function save() {
    const v = isEmi && !amount ? (worked ?? 0) : parseFloat(amount.replace(",", "."));
    if (!v || v <= 0) return setError(isEmi ? "Enter the payment, or the amount, interest and months to work it out." : "Enter an amount greater than 0.");
    if (isEmi && !number(emi.count)) return setError("Enter how many payments there are in all.");
    if (isEmi && [emi.principal, emi.rate].some((t) => Number.isNaN(number(t)))) return setError("Check the amount and interest: use numbers only.");
    if (!accountId) return setError("Pick an account.");
    setBusy(true);
    setError(null);
    try {
      const body = {
        type, amount: v, accountId, categoryId: categoryId || null, frequency, nextDate, note: note.trim(), tagIds,
        commitmentType: type === "income" ? "other" : kind,
        // What this screen doesn't show stays as it was set on the website.
        ...(editing ? { endDate: editing.endDate, alertsEnabled: editing.alertsEnabled, remindDaysBefore: editing.remindDaysBefore, autoPost: editing.autoPost, maxOccurrences: editing.maxOccurrences } : {}),
        ...(isEmi ? {
          principal: number(emi.principal), interestRate: number(emi.rate), maxOccurrences: number(emi.count), occurrenceCount: number(emi.paid) ?? 0,
          totalAmount: editing && editing.amount === v && editing.maxOccurrences === number(emi.count) ? editing.totalAmount : null,
        } : {}),
      };
      await api(editing ? `/recurring/${editing.id}` : "/recurring", { method: editing ? "PATCH" : "POST", body });
      await qc.invalidateQueries({ queryKey: qk.recurring() });
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.screen} edges={["top", "bottom"]}>
      <FormHeader title={editing ? "Edit schedule" : "New schedule"} onCancel={dismiss} />

      <ScrollView contentContainerStyle={{ padding: 16, gap: 22 }} keyboardShouldPersistTaps="handled">
        <Segmented options={[{ value: "expense", label: "Expense" }, { value: "income", label: "Income" }]} value={type} onChange={(t) => { setType(t); setCategoryId(null); }} tones={{ expense: colors.red, income: colors.green }} />

        {type === "expense" ? <Choice label="Type" options={KINDS} value={kind} onChange={setKind} /> : null}

        <View>
          <Text style={s.label}>Name</Text>
          <TextInput accessibilityLabel="Name" style={s.input} value={note} onChangeText={setNote} placeholder={isEmi ? "For example, phone instalment" : "For example, Netflix"} placeholderTextColor={colors.inkFaint} />
        </View>

        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 16 }}>
          {isEmi ? <Text style={[s.label, { flex: 1, marginBottom: 12 }]}>Next payment</Text> : <View style={{ flex: 1 }}>
            <Text style={s.label}>Amount</Text>
            <TextInput style={s.amount} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.inkFaint} accessibilityLabel="Amount" />
          </View>}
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

        {isEmi ? (
          <EmiFields values={emi} set={changePlan} amount={amount || null} onAmount={(t, payment) => { setAmount(t ?? ""); setWorked(payment); }}
            schedule={{ frequency, nextDate, dueDay: editing?.nextDate === nextDate ? editing.dueDay : null, accountId, note }} money={money.money} />
        ) : null}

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

        {error ? <Text style={s.error}>{error}</Text> : null}
      </ScrollView>

      <View style={s.footer}>
        <Button title={editing ? "Save changes" : "Add"} onPress={save} busy={busy} />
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
