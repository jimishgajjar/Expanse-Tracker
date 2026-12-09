import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Feather } from "@expo/vector-icons";
import { format, parseISO } from "date-fns";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { Loading } from "@/components/ui";
import { tapSuccess } from "@/lib/haptics";
import { colors, radius } from "@/lib/theme";
import { currentDraftScope, newDraftId, openDeviceDrafts } from "@/lib/device-drafts";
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
  const { data, reload, token, ready } = useApp();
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
            try { await device.post(draft); }
            catch (e) {
              if (!mounted.current) return;
              setAmount("");setNote("");setTagIds([]);
              Alert.alert("Review your device drafts",e instanceof Error ? e.message : "Could not confirm the save.");
              router.push("/device-drafts");
              return;
            }
          }
          if (deviceOnly) {
            setAmount("");setNote("");setTagIds([]);router.push("/device-drafts");return;
          }
        } else {
          // Uniqueness marker only, never a credential. Retain after network errors
          // (including reload failures after a successful write) until acknowledged.
          requestId.current ??= `native-${Date.now()}-${Array.from({ length: 3 }, () => Math.random().toString(36).slice(2)).join("")}`;
          await api("/transactions", { method: "POST", body: { ...body, requestId: requestId.current } });
        }
      }
      void reload();
      if (!mounted.current) return;
      requestId.current = null;
      if (asTab && !isEdit) { setAmount(""); setNote(""); setTagIds([]); }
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
      <View style={s.header}>
        <Pressable onPress={dismiss} hitSlop={12}>
          <Text style={s.cancel}>Cancel</Text>
        </Pressable>
        <Text style={s.title}>{isEdit ? "Edit transaction" : "New transaction"}</Text>
        {isEdit ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Delete transaction" onPress={()=>Alert.alert("Delete this transaction?","This removes the entry from your tracker.",[
            {text:"Keep",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>void remove()}])} hitSlop={12} disabled={busy}>
            <Feather name="trash-2" size={20} color={colors.red} />
          </Pressable>
        ) : (
          <View style={{ width: 54 }} />
        )}
      </View>

      {/* Amount hero */}
      <View style={[s.hero, { backgroundColor: accent + "0f" }]}>
        <View style={s.toggle}>
          {types.map((t) => (
            <Pressable
              key={t}
              onPress={() => {
                setType(t);
                setCategoryId(null);
              }}
              style={[s.toggleBtn, type === t && { backgroundColor: ACCENT[t] }]}
            >
              <Text style={[s.toggleText, type === t && { color: "#fff" }]}>{t[0].toUpperCase() + t.slice(1)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={s.amountRow}>
          <Text style={[s.currency, { color: accent }]}>{symbol}</Text>
          <TextInput
            style={[s.amountHero, { color: accent }]}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={accent + "44"}
            autoFocus={!isEdit}
          />
        </View>
        {!isEdit && type !== "transfer" && quick.length > 0 && (
          <View>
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

      <ScrollView contentContainerStyle={{ padding: 16, gap: 18 }} keyboardShouldPersistTaps="handled">
        {!isEdit && type !== "transfer" ? (
          <View>
            <Text style={s.label}>Type it</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput style={[s.input, { flex: 1 }]} value={sentence} onChangeText={setSentence} onSubmitEditing={() => void fill()} returnKeyType="done"
                placeholder="40 groceries yesterday" placeholderTextColor={colors.inkFaint} accessibilityLabel="Type the entry as a sentence" />
              <Pressable onPress={() => void fill()} disabled={filling || !sentence.trim()} accessibilityRole="button"
                style={{ minWidth: 60, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center", opacity: filling || !sentence.trim() ? 0.5 : 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "600", color: colors.ink }}>{filling ? "…" : "Fill"}</Text>
              </Pressable>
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
                <Row>
                  {accounts.map((a) => (
                    <Chip key={a.id} label={a.name} color={a.color} active={accountId === a.id} onPress={() => setAccountId(a.id)} />
                  ))}
                </Row>
              )}
            </View>
            <View>
              <Text style={s.label}>Category</Text>
              <Row>
                <Chip label="None" color={colors.inkSoft} active={!categoryId} onPress={() => setCategoryId(null)} />
                {categories.map((c) => (
                  <Chip key={c.id} label={c.name} color={c.color} active={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
                ))}
              </Row>
            </View>
            {allTags.length > 0 ? (
              <View>
                <Text style={s.label}>Tags</Text>
                <Row>
                  {allTags.map((t) => (
                    <Chip key={t.id} label={t.name} color={t.color} active={tagIds.includes(t.id)} onPress={() => toggleTag(t.id)} />
                  ))}
                </Row>
              </View>
            ) : null}
          </>
        )}

        <View>
          <Text style={s.label}>Note</Text>
          <TextInput style={s.input} value={note} onChangeText={setNote} placeholder="Optional" placeholderTextColor={colors.inkFaint} />
        </View>

        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        {isEdit && error && <Pressable accessibilityRole="button" disabled={busy} style={{minHeight:44,justifyContent:"center"}}
          onPress={()=>Alert.alert("Load the current entry?","This replaces your unsaved fields with the latest version from Activity.",[
            {text:"Keep editing",style:"cancel"},{text:"Load latest",onPress:()=>void loadLatest()}])}>
          <Text style={{color:colors.green}}>Review latest version</Text></Pressable>}
      </ScrollView>

      <View style={s.footer}>
        {scope && !isEdit && type!=="transfer" && <Pressable accessibilityRole="button" onPress={()=>void save(true)} disabled={busy} style={{minHeight:44,justifyContent:"center",alignItems:"center"}}>
          <Text style={{color:colors.green}}>Save as device draft</Text></Pressable>}
        <Pressable style={[s.save, { backgroundColor: accent }, busy && { opacity: 0.6 }]} onPress={()=>void save()} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.saveText}>{isEdit ? "Save changes" : `Add ${type}`}</Text>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function Row({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {children}
    </ScrollView>
  );
}

function Chip({ label, color, active, onPress }: { label: string; color: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, active ? { backgroundColor: color + "22", borderColor: color } : { borderColor: colors.border }]}>
      <Text style={[s.chipText, active && { color }]}>{label}</Text>
    </Pressable>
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
      <Row>
        {accounts.map((a) => (
          <Chip key={a.id} label={a.name} color={a.color} active={value === a.id} onPress={() => onChange(a.id)} />
        ))}
      </Row>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12 },
  cancel: { fontSize: 16, color: colors.inkSoft },
  title: { fontSize: 16, color: colors.ink, fontFamily: "SourceSerif4_600SemiBold" },
  hero: { alignItems: "center", paddingTop: 8, paddingBottom: 16, paddingHorizontal: 16, gap: 12 },
  toggle: { flexDirection: "row", backgroundColor: colors.card, borderRadius: radius.pill, padding: 4, gap: 4, borderWidth: 1, borderColor: colors.border },
  toggleBtn: { paddingVertical: 8, paddingHorizontal: 18, borderRadius: radius.pill },
  toggleText: { fontSize: 14, fontWeight: "600", color: colors.inkSoft },
  amountRow: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  quickChip: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  quickNote: { maxWidth: 150, color: colors.ink, fontSize: 14, fontWeight: "600" },
  quickAmount: { color: colors.inkSoft, fontSize: 13, fontVariant: ["tabular-nums"] },
  currency: { fontSize: 28, fontWeight: "700", marginRight: 4 },
  amountHero: { fontSize: 42, fontWeight: "700", letterSpacing: -1, minWidth: 90, padding: 0, fontVariant: ["tabular-nums"] },
  dateChip: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  dateText: { fontSize: 13, fontWeight: "600", color: colors.ink },
  label: { fontSize: 13, fontWeight: "600", color: colors.inkSoft, marginBottom: 8 },
  hint: { color: colors.inkSoft, fontSize: 14 },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 13, minHeight: 40, alignItems: "center", justifyContent: "center" },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.inkSoft },
  error: { color: colors.red, fontSize: 14 },
  footer: { padding: 16, borderTopWidth: 1, borderTopColor: colors.border },
  save: { borderRadius: radius.md, paddingVertical: 16, alignItems: "center" },
  saveText: { color: "#fff", fontSize: 16, fontWeight: "700", textTransform: "capitalize" },
});
