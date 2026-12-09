import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/text";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { amountOf, refreshCards, todayISO, useCards } from "@/lib/cards";
import { newDraftId } from "@/lib/device-drafts";
import { CardFace } from "@/components/card-face";
import { Choice, Field, FormScreen } from "@/components/form";
import { Loading } from "@/components/ui";
import { colors } from "@/lib/theme";
import type { CardLook } from "@/lib/types";

const NETWORKS = [{ value: "", label: "From the name" }, { value: "visa", label: "Visa" }, { value: "mastercard", label: "Mastercard" }, { value: "amex", label: "Amex" },
  { value: "rupay", label: "RuPay" }, { value: "discover", label: "Discover" }, { value: "jcb", label: "JCB" }, { value: "unionpay", label: "UnionPay" }, { value: "diners", label: "Diners Club" }];
const optional = (text: string) => (text.trim() ? amountOf(text) : null);

/** Add a card, or change its details. Editing never changes what is owed. */
export default function CardForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { ready, token } = useApp();
  const q = useCards(!!id);
  if (!ready || (id && q.isLoading)) return <Loading />;
  if (!token) return <Redirect href="/login" />;
  const editing = id ? q.data?.cards.find((c) => c.id === id) : undefined;
  if (id && !editing) return <Redirect href="/cards" />;
  return <Form key={id ?? "new"} editing={editing} />;
}

function Form({ editing }: { editing?: NonNullable<ReturnType<typeof useCards>["data"]>["cards"][number] }) {
  const api = bindApi();
  const { reload } = useApp();
  const router = useRouter();
  const show = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  const [name, setName] = useState(editing?.name ?? "");
  const [owed, setOwed] = useState("");
  const [bank, setBank] = useState(editing?.bank ?? "");
  const [network, setNetwork] = useState(editing?.network ?? "");
  const [holder, setHolder] = useState(editing?.holder ?? "");
  const [statementDay, setStatementDay] = useState(show(editing?.statementDay));
  const [dueDay, setDueDay] = useState(show(editing?.dueDay));
  const [limit, setLimit] = useState(show(editing?.limit));
  const [last4, setLast4] = useState(editing?.last4 ?? "");
  const [apr, setApr] = useState(show(editing?.apr));
  const [cashback, setCashback] = useState(show(editing?.cashbackRate));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One id for every retry of the same new card, so it can't be added twice.
  const request = useRef<string | null>(null);

  // The card is redrawn a moment after typing stops.
  const [typed, setTyped] = useState({ name, bank, network });
  useEffect(() => {
    const timer = setTimeout(() => setTyped({ name, bank, network }), 400);
    return () => clearTimeout(timer);
  }, [name, bank, network]);
  const look = useQuery({
    queryKey: ["card-look", typed.name, typed.bank, typed.network],
    queryFn: () => api<CardLook>(`/cards/look?${new URLSearchParams(typed)}`),
    placeholderData: (previous) => previous,
  });

  const dismiss = () => (router.canGoBack() ? router.back() : router.replace("/cards"));
  async function save() {
    if (!name.trim()) return setError("Give the card a name.");
    if (!editing && !Number.isFinite(amountOf(owed || "0"))) return setError("Enter what you owe today, or 0.");
    setBusy(true);
    setError(null);
    try {
      const body = {
        name: name.trim(), bank: bank.trim() || null, network: network || null, holder: holder.trim() || null, last4: last4.trim() || null,
        apr: optional(apr), cashbackRate: optional(cashback), limit: optional(limit), statementDay: optional(statementDay), dueDay: optional(dueDay), today: todayISO(),
      };
      if (editing) await api(`/cards/${editing.id}`, { method: "PATCH", body });
      else {
        request.current ??= newDraftId();
        await api("/cards", { method: "POST", body: { ...body, id: request.current, owed: amountOf(owed || "0") } });
      }
      await Promise.all([reload(), refreshCards()]);
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't confirm the save. Try again: it won't be added twice.");
      setBusy(false);
    }
  }

  return (
    <FormScreen title={editing ? "Edit card" : "Add a card"} onCancel={dismiss} onSave={save} saveLabel={editing ? "Save card" : "Add card"} busy={busy} error={error}>
      <View style={{ alignItems: "center" }}>
        <CardFace name={name} last4={last4 || null} holder={holder || null} look={look.data} />
      </View>
      <Field label="Card name" value={name} onChangeText={setName} placeholder={look.data?.example ?? "For example, Everyday Visa"} maxLength={60} autoFocus={!editing} />
      {!editing ? (
        <Field label="Owed today" value={owed} onChangeText={setOwed} keyboardType="decimal-pad" placeholder="0.00"
          hint="Record purchases from today on. Anything bought earlier is already in this amount, and it lowers your total balance because it is money you owe." />
      ) : null}
      <Field label="Bank" value={bank} onChangeText={setBank} placeholder="From the name" maxLength={40} autoCorrect={false} />
      <Choice label="Network" options={NETWORKS} value={network} onChange={setNetwork} />
      <Field label="Name on card" value={holder} onChangeText={setHolder} placeholder="Optional" maxLength={40} autoCorrect={false} autoCapitalize="words" />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field half label="Statement day" value={statementDay} onChangeText={setStatementDay} keyboardType="number-pad" placeholder="1 to 31" maxLength={2} />
        <Field half label="Due day" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="1 to 31" maxLength={2} />
      </View>
      <Text style={{ fontSize: 12, color: colors.inkSoft, marginTop: -8, lineHeight: 17 }}>
        The statement day is the day your bill is generated. You&apos;re reminded to enter it the day after.
      </Text>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field half label="Credit limit" value={limit} onChangeText={setLimit} keyboardType="decimal-pad" placeholder="Optional" />
        <Field half label="Last 4 digits" value={last4} onChangeText={(t) => setLast4(t.replace(/\D/g, ""))} keyboardType="number-pad" placeholder="Optional" maxLength={4} />
      </View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field half label="Interest, % a year" value={apr} onChangeText={setApr} keyboardType="decimal-pad" placeholder="Optional" />
        <Field half label="Cashback, %" value={cashback} onChangeText={setCashback} keyboardType="decimal-pad" placeholder="Optional" />
      </View>
    </FormScreen>
  );
}
