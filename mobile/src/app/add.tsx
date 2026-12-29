import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Feather } from "@expo/vector-icons";
import { format, parseISO } from "date-fns";
import { useApp } from "@/lib/store";
import { useQuery } from "@tanstack/react-query";
import { bindApi } from "@/lib/api";
import { qk, queryClient } from "@/lib/query";
import { Button, Chip, ChipRow, FormHeader, IconButton, Loading, Progress, Segmented } from "@/components/ui";
import { tapSuccess } from "@/lib/haptics";
import { colors, kit, radius } from "@/lib/theme";
import { currentDraftScope, newDraftId, openDeviceDrafts } from "@/lib/device-drafts";
import { NewReceipt, SavedReceipt } from "@/components/receipt-photo";
import { attachPhoto, type Photo } from "@/lib/receipts";
import type { Transaction } from "@/lib/types";

function todayISO() {
  return format(new Date(), "yyyy-MM-dd");
}

type TxType = "expense" | "income" | "transfer";
const ACCENT: Record<TxType, string> = { expense: colors.red, income: colors.green, transfer: colors.ink };

export default function TransactionForm({ asTab = false }: { asTab?: boolean }) {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const {data,ready,token}=useApp();
  if (!ready || (id && token && !data)) return <Loading/>;
  if (!token) return <Redirect href="/login"/>;
  if (id && !data?.transactions.some(t=>t.id===id)) return <Redirect href="/activity"/>;
  return <EntryForm key={id ?? "new"} asTab={asTab}/>;
}
function EntryForm({asTab}:{asTab:boolean}) {
  const api = bindApi();
  const { data, reload, token, ready, money } = useApp();
  const router = useRouter();
  // "account" starts a new entry on that account, such as a purchase on a credit card.
  const { id, account: startOn } = useLocalSearchParams<{ id?: string; account?: string }>();
  const editing = id ? data?.transactions.find((t) => t.id === id) : undefined;
  const isEdit = !!editing;
  const originalRevision=useRef(editing?.revision);
  const scope=currentDraftScope();

  const accounts = (data?.accounts ?? []).filter((a) => !a.archived);
  const allTags = data?.tags ?? [];

  const [type, setType] = useState<TxType>(editing?.type ?? "expense");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [accountId, setAccountId] = useState(editing?.accountId ?? accounts.find((a) => a.id === startOn)?.id ?? accounts[0]?.id ?? "");
  const [fromAccountId, setFromAccountId] = useState(accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(accounts.find((a) => a.id !== accounts[0]?.id)?.id ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(editing?.categoryId ?? null);
  const [tagIds, setTagIds] = useState<string[]>(editing?.tags.map((t) => t.id) ?? []);
  const [note, setNote] = useState(editing?.note ?? "");
  const [date, setDate] = useState(editing?.date ?? todayISO());
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [showDate, setShowDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const [sentence, setSentence] = useState("");
  const [filling, setFilling] = useState(false);
  // The server reads the sentence, so the phone and the website understand it the same way.
  async function fill() {
    if (!sentence.trim() || filling) return;
    setFilling(true);
    setError(null);
    try {
      const { entry } = await api<{ entry: { type?: "income" | "expense"; amount?: string; date?: string; accountId?: string; categoryId?: string; note: string } }>(
        "/quick-parse", { method: "POST", body: { text: sentence, today: todayISO() } });
      if (!entry.amount) { setError("Start with the amount, like: 40 groceries yesterday."); return; }
      if (entry.type) setType(entry.type);
      setAmount(entry.amount);
      if (entry.date) setDate(entry.date);
      if (entry.accountId) setAccountId(entry.accountId);
      setCategoryId(entry.categoryId ?? null);
      setNote(entry.note);
      setSentence("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that. Fill the fields below instead.");
    } finally {
      setFilling(false);
    }
  }
  const submitting = useRef(false);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);

  // The native Add tab may mount while bootstrap data is still loading.
  useEffect(() => {
    if (!accounts.length) return;
    if (!accountId) setAccountId(accounts.find((a) => a.id === startOn)?.id ?? accounts[0].id);
    if (!fromAccountId) setFromAccountId(accounts[0].id);
    if (!toAccountId) setToAccountId(accounts.find((a) => a.id !== accounts[0].id)?.id ?? "");
  }, [accounts, accountId, fromAccountId, toAccountId, startOn]);

  const categories = useMemo(
    () => (data?.categories ?? []).filter((c) => c.kind === (type === "income" ? "income" : "expense")),
    [data, type],
  );
  const dismiss = () => asTab ? router.navigate("/home") : (router.canGoBack() ? router.back() : router.replace("/home"));
  const types: TxType[] = isEdit ? ["expense", "income"] : ["expense", "income", "transfer"];
  // Repeat entries (same description, account and category twice in 120 days) for one-tap fill.
  type Quick = { type: "income" | "expense"; note: string; accountId: string; categoryId: string | null; amount: number };
  const [quick, setQuick] = useState<Quick[]>([]);
  useEffect(() => {
    if (isEdit) return;
    let live = true;
    api<{ entries: Quick[] }>("/quick-entries")
      .then((r) => { if (live) setQuick(r.entries.filter((e) => accounts.some((a) => a.id === e.accountId))); })
      .catch(() => { /* Offline or older server: quick add simply stays hidden. */ });
    return () => { live = false; };
    // Fetch once per screen; accounts only filter the result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit]);
  // The category's monthly limit, for the month this entry falls in. It only informs, never blocks.
  const limitQuery = useQuery({
    queryKey: [...qk.budgets(), "check", categoryId, date, id ?? ""],
    queryFn: () => api<{ limit: { name: string; limit: number; spent: number } | null }>(
      `/budgets/check?category=${encodeURIComponent(categoryId!)}&date=${date}${id ? `&exclude=${encodeURIComponent(id)}` : ""}`),
    enabled: type === "expense" && !!categoryId,
    staleTime: 0,
  });
  const limit = type === "expense" && categoryId ? limitQuery.data?.limit ?? null : null;
  const typed = Number(amount.replace(",", "."));
  const used = limit ? Math.round((limit.spent + (typed > 0 ? typed : 0)) * 100) / 100 : 0;
  const overLimit = !!limit && used > limit.limit;
  const accent = ACCENT[type];
  const symbol = data?.settings.currency ?? "";

  if (!ready) return <Loading />;
  if (!token) return <Redirect href="/login" />;

  async function save(deviceOnly = false) {
    if (submitting.current) return;
    if (!isEdit && Platform.OS !== "web" && !scope) return setError("Reopen this tracker with permission to add transactions.");
    const value = Number(amount.replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) return setError("Enter an amount greater than 0.");
    if (type !== "transfer" && !accountId) return setError("Pick an account.");
    submitting.current = true;
    setBusy(true);
    setError(null);
    // Set once the server confirms a new entry, so its photo can follow.
    let savedId: string | null = null;
    try {
      if (type === "transfer") {
        if (fromAccountId === toAccountId) {
          setError("Choose two different accounts.");
          setBusy(false);
          return;
        }
        await api("/transfers", { method: "POST", body: { amount: value, date, note: note.trim(), fromAccountId, toAccountId } });
      } else {
        const body = { type, amount: value, date, accountId, categoryId: categoryId || null, note: note.trim(), tagIds };
        if (isEdit) {
          if (!originalRevision.current) throw Error("Reopen this entry on an updated server to edit safely.");
          await api(`/transactions/${editing!.id}`, { method: "PATCH", body:{...body,expectedRevision:originalRevision.current} });
        } else if (scope) {
          const device=openDeviceDrafts(scope);
          const draft=await device.save(newDraftId(),0,{...body,type,amount:amount.trim().replace(",",".")});
          if (!deviceOnly) {
            try { savedId = (await device.post(draft)).transactionId; }
            catch (e) {
              if (!mounted.current) return;
              setAmount("");setNote("");setTagIds([]);setPhoto(null);
              Alert.alert("Review your device drafts",(e instanceof Error ? e.message : "Could not confirm the save.")+(photo ? " The receipt photo was not kept: add it once the entry is posted." : ""));
              router.push("/device-drafts");
              return;
            }
          }
          if (deviceOnly) {
            setAmount("");setNote("");setTagIds([]);setPhoto(null);router.push("/device-drafts");return;
          }
        } else {
          // Uniqueness marker only, never a credential. Retain after network errors
          // (including reload failures after a successful write) until acknowledged.
          requestId.current ??= `native-${Date.now()}-${Array.from({ length: 3 }, () => Math.random().toString(36).slice(2)).join("")}`;
          const made = await api<{ data?: { id: string } }>("/transactions", { method: "POST", body: { ...body, requestId: requestId.current } });
          savedId = made.data?.id ?? null;
        }
      }
      if (photo && savedId) {
        // The entry is already saved, so a failed photo must never look like a failed entry.
        try { await attachPhoto(api, savedId, photo); }
        catch (e) {
          Alert.alert("Entry saved, photo not added", (e instanceof Error ? e.message : "The photo could not be sent.") + " Open the entry in Activity to add the photo again.");
        }
      }
      void reload();
      void queryClient.invalidateQueries({ queryKey: qk.budgets() });
      if (!mounted.current) return;
      requestId.current = null;
      if (asTab && !isEdit) { setAmount(""); setNote(""); setTagIds([]); setPhoto(null); }
      tapSuccess();
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
        if (!originalRevision.current) throw Error("Reopen the latest version before deleting.");
        await api(`/transactions/${editing!.id}?revision=${encodeURIComponent(originalRevision.current)}`, { method: "DELETE" });
      await reload();
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete.");
      setBusy(false);
    }
  }

  const toggleTag = (tid: string) =>
    setTagIds((ids) => (ids.includes(tid) ? ids.filter((x) => x !== tid) : [...ids, tid]));

  async function loadLatest() {
    if (!editing) return;
    setBusy(true);
    try {
      const page=await api<{transactions:Transaction[]}>("/transactions?range=month&date="+encodeURIComponent(editing.date));
      const entry=page.transactions.find(t=>t.id===editing.id);
      if (!entry?.revision) throw Error("This entry is unavailable in its original period. Check Activity.");
      originalRevision.current=entry.revision;
      setType(entry.type);setAmount(String(entry.amount));setDate(entry.date);setNote(entry.note);
      setAccountId(entry.accountId??"");setCategoryId(entry.categoryId);setTagIds(entry.tags.map(t=>t.id));setError(null);
    } catch(e) {setError(e instanceof Error?e.message:"Could not load the current entry.");}
    finally {setBusy(false);}
  }

  return (
    <SafeAreaView style={s.screen} edges={asTab ? ["top"] : ["top", "bottom"]}>
      <FormHeader title={isEdit ? "Edit transaction" : "New transaction"} onCancel={dismiss} right={isEdit ? (
        <IconButton icon="trash-2" label="Delete transaction" color={colors.red} disabled={busy} onPress={()=>Alert.alert("Delete this transaction?","This removes the entry from your tracker.",[
          {text:"Keep",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>void remove()}])} />
      ) : undefined} />

      {/* Amount hero */}
      <View style={s.hero}>
        <Segmented style={{ alignSelf: "stretch" }} options={types.map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))} value={type} tones={ACCENT}
          onChange={(t) => { setType(t); setCategoryId(null); }} />
        <View style={s.amountRow}>
          <Text style={[s.currency, { color: accent }]}>{symbol}</Text>
          <TextInput
            style={[s.amountHero, { color: accent, width: Math.min(280, Math.max(4, amount.length) * 33 + 8) }]}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel="Amount"
            autoFocus={!isEdit}
          />
        </View>
        {!isEdit && type !== "transfer" && quick.length > 0 && (
          <View style={{ alignSelf: "stretch" }}>
            <Text style={s.label}>Quick add</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {quick.map((q) => (
                <Pressable
                  key={`${q.type}:${q.note}:${q.accountId}:${q.categoryId}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Fill ${q.note}, ${symbol}${q.amount}`}
                  onPress={() => { setType(q.type); setAmount(String(q.amount)); setNote(q.note); setAccountId(q.accountId); setCategoryId(q.categoryId); setError(null); }}
                  style={({ pressed }) => [s.quickChip, pressed && { opacity: 0.6 }]}
                >
                  <Text style={s.quickNote} numberOfLines={1}>{q.note}</Text>
                  <Text style={s.quickAmount}>{symbol}{q.amount.toFixed(2)}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}
        <Pressable style={s.dateChip} onPress={() => setShowDate((v) => !v)}>
          <Feather name="calendar" size={14} color={colors.inkSoft} />
          <Text style={s.dateText}>{format(parseISO(date), "EEE, d MMM yyyy")}</Text>
        </Pressable>
      </View>
      {showDate ? (
        <DateTimePicker
          value={parseISO(date)}
          mode="date"
          display={Platform.OS === "ios" ? "inline" : "default"}
          onChange={(_e, selected) => {
            if (Platform.OS !== "ios") setShowDate(false);
            if (selected) setDate(format(selected, "yyyy-MM-dd"));
          }}
        />
      ) : null}

      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 22 }} keyboardShouldPersistTaps="handled">
        {!isEdit && type !== "transfer" ? (
          <View>
            <Text style={s.label}>Type it</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput style={[s.input, { flex: 1 }]} value={sentence} onChangeText={setSentence} onSubmitEditing={() => void fill()} returnKeyType="done"
                placeholder="40 groceries yesterday" placeholderTextColor={colors.inkFaint} accessibilityLabel="Type the entry as a sentence" />
              <Button title="Fill" kind="soft" onPress={() => void fill()} busy={filling} disabled={!sentence.trim()} />
            </View>
            <Text style={s.hint}>Fills the amount, date, account, category and note below. Check them, then save.</Text>
          </View>
        ) : null}
        {data?.finance?.report && <Text style={s.hint}>This records an original tracker entry. For a currency conversion, card payment, or loan booking, use More → Debt &amp; currencies on the website.</Text>}
        {type === "transfer" ? (
          <>
            <Picker label="From account" accounts={accounts} value={fromAccountId} onChange={setFromAccountId} />
            <Picker label="To account" accounts={accounts} value={toAccountId} onChange={setToAccountId} />
          </>
        ) : (
          <>
            <View>
              <Text style={s.label}>Account</Text>
              {accounts.length === 0 ? (
                <Text style={s.hint}>No accounts loaded yet. Go back to Home and pull to refresh.</Text>
              ) : (
                <ChipRow>
                  {accounts.map((a) => (
                    <Chip key={a.id} label={a.name} color={a.color} active={accountId === a.id} onPress={() => setAccountId(a.id)} />
                  ))}
                </ChipRow>
              )}
            </View>
            <View>
              <Text style={s.label}>Category</Text>
              <ChipRow>
                <Chip label="None" color={colors.inkSoft} active={!categoryId} onPress={() => setCategoryId(null)} />
                {categories.map((c) => (
                  <Chip key={c.id} label={c.name} color={c.color} active={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
                ))}
              </ChipRow>
              {limit ? (
                <View style={{ marginTop: 12, gap: 8 }} accessibilityLiveRegion="polite">
                  <Text style={[s.limitText, overLimit && { color: colors.red }]}>
                    {overLimit ? `Over your ${limit.name} limit by ${money.money(used - limit.limit)}` : `${money.money(limit.limit - used)} left for ${limit.name} in ${format(parseISO(date), "MMMM")}`}
                  </Text>
                  <Progress percent={(used / limit.limit) * 100} color={overLimit ? colors.red : colors.green} label={`${limit.name} limit used`} />
                  <Text style={[s.hint, { marginTop: 0 }]}>{money.money(used)} of {money.money(limit.limit)} used, with this expense.</Text>
                </View>
              ) : null}
            </View>
            {allTags.length > 0 ? (
              <View>
                <Text style={s.label}>Tags</Text>
                <ChipRow>
                  {allTags.map((t) => (
                    <Chip key={t.id} label={t.name} color={t.color} active={tagIds.includes(t.id)} onPress={() => toggleTag(t.id)} />
                  ))}
                </ChipRow>
              </View>
            ) : null}
          </>
        )}

        <View>
          <Text style={s.label}>Note</Text>
          <TextInput style={s.input} value={note} onChangeText={setNote} placeholder="Optional" placeholderTextColor={colors.inkFaint} />
        </View>

        {type === "transfer" ? null : editing ? <SavedReceipt entry={editing.id} /> : <NewReceipt photo={photo} onChange={setPhoto} busy={busy} />}

        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        {isEdit && error && <Pressable accessibilityRole="button" disabled={busy} style={{minHeight:44,justifyContent:"center"}}
          onPress={()=>Alert.alert("Load the current entry?","This replaces your unsaved fields with the latest version from Activity.",[
            {text:"Keep editing",style:"cancel"},{text:"Load latest",onPress:()=>void loadLatest()}])}>
          <Text style={{color:colors.green,fontWeight:"600"}}>Review latest version</Text></Pressable>}
      </ScrollView>

      <View style={s.footer}>
        {scope && !isEdit && type!=="transfer" && !photo ? <Button small kind="outline" title="Save as device draft" onPress={()=>void save(true)} disabled={busy} /> : null}
        <Button title={isEdit ? "Save changes" : overLimit ? "Add anyway" : `Add ${type}`} onPress={()=>void save()} busy={busy} color={accent} />
      </View>
    </SafeAreaView>
  );
}

function Picker({
  label,
  accounts,
  value,
  onChange,
}: {
  label: string;
  accounts: { id: string; name: string; color: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <View>
      <Text style={s.label}>{label}</Text>
      <ChipRow>
        {accounts.map((a) => (
          <Chip key={a.id} label={a.name} color={a.color} active={value === a.id} onPress={() => onChange(a.id)} />
        ))}
      </ChipRow>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  hero: { alignItems: "center", paddingTop: 6, paddingBottom: 14, paddingHorizontal: 16, gap: 14 },
  amountRow: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  quickChip: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.card },
  quickNote: { maxWidth: 150, color: colors.ink, fontSize: 14, fontWeight: "600" },
  quickAmount: { color: colors.inkSoft, fontSize: 14, fontVariant: ["tabular-nums"] },
  currency: { fontSize: 30, fontWeight: "600", marginRight: 6 },
  amountHero: { fontSize: 56, fontWeight: "600", letterSpacing: -2, padding: 0, fontVariant: ["tabular-nums"] },
  dateChip: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 18 },
  dateText: { fontSize: 15, fontWeight: "600", color: colors.ink },
  label: kit.label,
  limitText: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  hint: { color: colors.inkSoft, fontSize: 13, lineHeight: 19, marginTop: 8 },
  input: kit.input,
  error: { color: colors.red, fontSize: 14 },
  footer: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
});
