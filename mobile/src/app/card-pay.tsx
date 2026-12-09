import { useRef, useState } from "react";
import { Text } from "@/components/text";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { amountOf, refreshCards, todayISO, useCards } from "@/lib/cards";
import { newDraftId } from "@/lib/device-drafts";
import { Choice, DateField, Field, FormScreen } from "@/components/form";
import { Loading } from "@/components/ui";
import { colors } from "@/lib/theme";
import type { Card } from "@/lib/types";

/** Record a payment you made on a card, from the account you choose. */
export default function CardPay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ready, token, data } = useApp();
  const q = useCards();
  if (!ready || q.isLoading || !data) return <Loading />;
  if (!token) return <Redirect href="/login" />;
  const card = q.data?.cards.find((c) => c.id === id);
  if (!card) return <Redirect href="/cards" />;
  return <Form key={card.id} card={card} />;
}

function Form({ card }: { card: Card }) {
  const api = bindApi();
  const { data, money, reload } = useApp();
  const router = useRouter();
  const from = (data?.accounts ?? []).filter((a) => !a.archived && a.type !== "card" && a.type !== "investment");
  const [amount, setAmount] = useState(() => { const n = card.status.remaining || Math.max(0, card.owed); return n ? n.toFixed(2) : ""; });
  const [account, setAccount] = useState(from.length === 1 ? from[0].id : "");
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The same id goes with every retry of the same payment, so it can't be recorded twice.
  const request = useRef<{ key: string; id: string } | null>(null);

  const value = amountOf(amount);
  const source = from.find((a) => a.id === account);
  const owed = Math.max(0, card.owed);
  const dismiss = () => (router.canGoBack() ? router.back() : router.replace("/cards"));
  async function save() {
    if (!(value > 0)) return setError("Enter an amount greater than zero.");
    if (!account) return setError("Choose the account you paid from.");
    setBusy(true);
    setError(null);
    try {
      const key = JSON.stringify([value, account, date]);
      if (request.current?.key !== key) request.current = { key, id: newDraftId() };
      await api(`/cards/${card.id}/pay`, { method: "POST", body: { id: request.current.id, from: account, amount: value, date } });
      await Promise.all([reload(), refreshCards()]);
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't confirm the payment. Try again: it won't be recorded twice.");
      setBusy(false);
    }
  }

  return (
    <FormScreen title={`Pay ${card.name}`} onCancel={dismiss} onSave={save} saveLabel="Record payment" busy={busy} error={error}>
      <Field label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" autoFocus={!amount} />
      {from.length ? (
        <Choice label="Paid from" value={account} onChange={setAccount} options={from.map((a) => ({ value: a.id, label: a.name, detail: money.balance(a.balance) }))} />
      ) : <Text style={{ color: colors.red, fontSize: 14 }}>Add a bank or cash account first, to pay this card from.</Text>}
      <DateField label="Date" value={date} onChange={setDate} />
      <Text style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 17 }}>
        This records a payment you made. It doesn&apos;t move real money, and it isn&apos;t counted as spending.
        {value > owed ? ` It is more than the ${money.money(owed)} recorded as owed.` : ""}
        {source && value > source.balance ? ` It is more than the ${money.balance(source.balance)} in ${source.name}.` : ""}
      </Text>
    </FormScreen>
  );
}
