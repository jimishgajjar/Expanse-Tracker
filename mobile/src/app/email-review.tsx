import { useState } from "react";
import { View } from "react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { Choice, DateField, Field, FormScreen } from "@/components/form";
import { Text } from "@/components/text";
import { Chip, ChipRow, Loading } from "@/components/ui";
import { bindApi } from "@/lib/api";
import { amountOf, refreshCards } from "@/lib/cards";
import { doubtAbout, KINDS, showInbox, useEmailInbox, type EmailEntry, type EmailInbox } from "@/lib/email-inbox";
import { useApp } from "@/lib/store";
import { colors, kit } from "@/lib/theme";

/** Check one bank email against what will be saved, then add it. */
export default function EmailReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useApp();
  const q = useEmailInbox();
  if (q.isLoading || !data) return <Loading />;
  const entry = q.data?.entries.find((e) => e.id === id);
  if (!entry) return <Redirect href="/card-emails" />;
  return <Form key={entry.id} entry={entry} />;
}

function Form({ entry: e }: { entry: EmailEntry }) {
  const api = bindApi();
  const router = useRouter();
  const { data, reload } = useApp();
  const accounts = (data?.accounts ?? []).filter((a) => !a.archived);
  const cards = accounts.filter((a) => a.type === "card"), others = accounts.filter((a) => a.type !== "card");
  const cardOnly = e.kind === "payment" || e.kind === "statement";
  const [amount, setAmount] = useState(e.amount === null ? "" : e.amount.toFixed(2));
  const [date, setDate] = useState(e.date);
  // A purchase can come from a card or a bank account, so an unknown one is never guessed.
  const [account, setAccount] = useState(e.accountId ?? (cardOnly && cards.length === 1 ? cards[0].id : ""));
  const [title, setTitle] = useState(e.merchant);
  const [tags, setTags] = useState<string[]>([]);
  /** Only these become an entry of their own, with a title, category and tags. */
  const entryKind = e.kind === "purchase" ? "expense" : e.kind === "refund" ? "income" : null;
  const [category, setCategory] = useState((data?.categories ?? []).some((c) => c.id === e.category) ? e.category! : "");
  const [from, setFrom] = useState(others.length === 1 ? others[0].id : "");
  const [due, setDue] = useState(e.due ?? "");
  const [minimum, setMinimum] = useState(e.minimum === null ? "" : e.minimum.toFixed(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = (list: typeof accounts) => list.map((a) => ({ value: a.id, label: a.name }));
  const back = () => (router.canGoBack() ? router.back() : router.replace("/card-emails"));

  async function save() {
    if (busy) return;
    if (!(amountOf(amount) > 0)) return setError("Enter an amount greater than zero.");
    if (!account) return setError(cardOnly ? "Choose the card." : "Choose the account.");
    if (e.kind === "payment" && !from) return setError("Choose the account the payment came from.");
    setBusy(true);
    setError(null);
    const onCard = cards.some((c) => c.id === account);
    try {
      // The server uses the email's own id, so a second try can never add it twice.
      showInbox(await api<EmailInbox>("/email", { method: "POST", body: { action: "add", entry: {
        id: e.id, account, amount: amountOf(amount), date, note: title.trim() || (onCard ? "" : e.kind === "refund" ? "Money in" : "Bank payment"),
        category: category || null, tags, from: from || null, due: due || null, minimum: minimum.trim() ? amountOf(minimum) : null,
      } } }));
      void Promise.all([reload(), refreshCards()]).catch(() => {});
      back();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Couldn't confirm the save. Try again: it won't be recorded twice.");
      setBusy(false);
    }
  }

  return (
    <FormScreen title={KINDS[e.kind].label} onCancel={back} onSave={save} saveLabel={KINDS[e.kind].save} busy={busy} error={error}>
      <Text style={{ fontSize: 14, lineHeight: 20, color: colors.inkSoft }}>From “{e.subject}” · {e.sender}. Check each field against the email before saving.</Text>
      {doubtAbout(e) ? <Text style={{ fontSize: 14, lineHeight: 20, color: colors.red }}>{doubtAbout(e)}</Text> : null}
      {entryKind ? <Field label="Title" value={title} onChangeText={setTitle} maxLength={200} placeholder="Shop or what it was for" /> : null}
      <Field label={e.kind === "statement" ? "Bill total" : "Amount"} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00"
        hint={e.amount === null ? "The email didn't give an amount in your tracker's currency. Enter the amount from your bank." : undefined} />
      <DateField label={e.kind === "statement" ? "Statement date" : "Date"} value={date} onChange={setDate} />
      <Choice label={cardOnly ? "Card" : e.kind === "refund" ? "Paid into" : "Paid with"} value={account} onChange={setAccount} options={pick(cardOnly ? cards : accounts)} />
      {entryKind ? (
        <Choice label="Category" value={category} onChange={setCategory}
          options={[{ value: "", label: "No category" }, ...(data?.categories ?? []).filter((c) => c.kind === entryKind).map((c) => ({ value: c.id, label: c.name }))]} />
      ) : null}
      {entryKind && data?.tags.length ? (
        <View>
          <Text style={kit.label}>Tags (optional)</Text>
          <ChipRow>
            {data.tags.map((t) => {
              const on = tags.includes(t.id);
              return <Chip key={t.id} role="checkbox" label={`${on ? "✓ " : ""}${t.name}`} color={t.color} active={on}
                onPress={() => setTags((now) => (on ? now.filter((id) => id !== t.id) : [...now, t.id]))} />;
            })}
          </ChipRow>
        </View>
      ) : null}
      {e.kind === "payment" ? <Choice label="Paid from" value={from} onChange={setFrom} options={pick(others)} /> : null}
      {e.kind === "statement" ? (
        <>
          <DateField label="Pay by (optional)" value={due} onChange={setDue} />
          <Field label="Minimum payment (optional)" value={minimum} onChangeText={setMinimum} keyboardType="decimal-pad" placeholder="0.00" />
        </>
      ) : null}
      <Text style={{ fontSize: 13, lineHeight: 19, color: colors.inkSoft }}>
        {e.kind === "payment" ? "Recorded as a transfer to the card, not as spending."
          : e.kind === "statement" ? "Saves the bill on the card so you can see what is due. No entry is added."
          : e.kind === "refund" ? "Added as income on this account, or as money back if it is a card." : "Added as an expense, the same as entering it by hand."}
      </Text>
    </FormScreen>
  );
}
