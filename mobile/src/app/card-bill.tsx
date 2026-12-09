import { useState } from "react";
import { Text } from "@/components/text";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { amountOf, refreshCards, shortDay, useCards } from "@/lib/cards";
import { DateField, Field, FormScreen } from "@/components/form";
import { Loading } from "@/components/ui";
import { colors } from "@/lib/theme";
import type { Card } from "@/lib/types";

/** Type in a bill's total and due date. Changes no entry or balance. */
export default function CardBill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ready, token } = useApp();
  const q = useCards();
  if (!ready || q.isLoading) return <Loading />;
  if (!token) return <Redirect href="/login" />;
  const card = q.data?.cards.find((c) => c.id === id);
  if (!card || !card.status.close) return <Redirect href="/cards" />;
  return <Form key={card.id} card={card} close={card.status.close} />;
}

function Form({ card, close }: { card: Card; close: string }) {
  const api = bindApi();
  const { reload } = useApp();
  const router = useRouter();
  const [amount, setAmount] = useState(card.statementDate === close && card.statementAmount !== null ? String(card.statementAmount) : "");
  const [due, setDue] = useState(card.status.due ?? "");
  const [minimum, setMinimum] = useState(card.statementDate === close && card.statementMinimum !== null ? String(card.statementMinimum) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dismiss = () => (router.canGoBack() ? router.back() : router.replace("/cards"));
  async function save() {
    const value = amountOf(amount);
    if (amount.trim() === "" || !Number.isFinite(value)) return setError("Enter the total from the bill.");
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return setError("Enter the due date as year-month-day, like 2026-12-11.");
    setBusy(true);
    setError(null);
    try {
      await api(`/cards/${card.id}/bill`, { method: "POST", body: { date: close, amount: value, due: due || null, minimum: minimum.trim() ? amountOf(minimum) : null } });
      await Promise.all([reload(), refreshCards()]);
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't confirm the save. Try again.");
      setBusy(false);
    }
  }

  return (
    <FormScreen title={`${card.name} bill`} onCancel={dismiss} onSave={save} saveLabel="Save bill" busy={busy} error={error}>
      <Field label={`Total on the ${shortDay(close)} bill`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" autoFocus={!amount} />
      <DateField label="Due date on the bill" value={due} onChange={setDue} />
      <Field label="Minimum payment" value={minimum} onChangeText={setMinimum} keyboardType="decimal-pad" placeholder="Optional" />
      <Text style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 17 }}>
        You&apos;re reminded before this due date. The total is compared with what is recorded here; no entry or balance changes.
      </Text>
    </FormScreen>
  );
}
