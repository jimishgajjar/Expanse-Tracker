import { useState, type Dispatch, type SetStateAction } from "react";
import { StyleSheet, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Text, TextInput } from "@/components/text";
import { Button, Card, DeepPanel, IconButton, SectionTitle, TextLink } from "@/components/ui";
import { Line, MonthBar, Note, Waiting, deep, type Money } from "@/components/planning/parts";
import { bindApi } from "@/lib/api";
import { addMonth, monthName, thisMonth } from "@/lib/months";
import { qk } from "@/lib/query";
import { useApp } from "@/lib/store";
import { colors, kit } from "@/lib/theme";
import type { MonthReview } from "@/lib/types";

/** What was typed but not saved, by tracker and month. */
export type ReviewDrafts = Record<string, { notes: string; agreed: string[] } | undefined>;

export function ReviewSection({ month, setMonth, money, drafts, setDrafts }: { month: string; setMonth: (month: string) => void; money: Money; drafts: ReviewDrafts; setDrafts: Dispatch<SetStateAction<ReviewDrafts>> }) {
  const api = bindApi();
  const { data } = useApp();
  const latest = thisMonth();
  const q = useQuery({ queryKey: qk.planning("review", month), queryFn: () => api<{ review: MonthReview }>(month === latest ? "/planning/review" : `/planning/review?month=${month}`), refetchOnMount: "always" });
  const r = q.data?.review;
  const key = `${data?.activeWorkspaceId}:${r?.month ?? month}`;
  return (
    <View>
      <MonthBar month={month} shown={r?.month ?? month} latest={latest} onChange={setMonth} />
      {r ? <Review key={key} r={r} money={money} draft={drafts[key]} setDraft={(d) => setDrafts((all) => ({ ...all, [key]: d }))} /> : <Waiting failed={q.error} onRetry={() => void q.refetch()} />}
    </View>
  );
}

function Review({ r, money, draft, setDraft }: { r: MonthReview; money: Money; draft: ReviewDrafts[string]; setDraft: (d: ReviewDrafts[string]) => void }) {
  const router = useRouter();
  const last = monthName(addMonth(r.month, -1)), kept = r.income - r.expense;
  // A month still running is compared with the same days of the month before.
  const now = r.soFar ?? r, before = r.soFar ? r.soFar.label : last;
  return (
    <>
      <DeepPanel>
        <Text style={deep.soft}>{kept < 0 ? "Overspent" : r.soFar ? "Kept so far" : "Kept"}</Text>
        <Text style={deep.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{money.money(kept)}</Text>
        <Text style={deep.soft}>{money.money(r.income)} came in, {money.money(r.expense)} went out</Text>
      </DeepPanel>

      <SectionTitle>What changed</SectionTitle>
      <Card style={{ padding: 0 }}>
        <Line first label="Money in" detail={change(now.income, r.prevIncome, before, money)} value={money.money(now.income)} />
        <Line label="Money out" detail={change(now.expense, r.prevExpense, before, money)} value={money.money(now.expense)} />
        {r.movers.filter((m) => Math.abs(m.now - m.before) >= 0.01).map((m) => (
          <Line key={m.name} label={m.name} detail={change(m.now, m.before, before, money)} value={money.money(m.now)} color={m.now > m.before ? colors.red : colors.green} />
        ))}
      </Card>
      <Letter month={r.month} />

      <SectionTitle>Needs a decision</SectionTitle>
      {r.overBudget.length || r.uncategorised ? (
        <Card style={{ padding: 0 }}>
          {r.overBudget.map((b, i) => <Line key={b.name} first={i === 0} label={b.name} detail={`${money.money(b.spent)} of ${money.money(b.budget)}`} value={`${money.money(b.spent - b.budget)} over`} color={colors.red} />)}
          {r.uncategorised ? (
            <View style={[s.sort, r.overBudget.length > 0 && kit.divider]}>
              <Text style={{ flex: 1, fontSize: 15 }}>{r.uncategorised} {r.uncategorised === 1 ? "entry has" : "entries have"} no category</Text>
              <TextLink title="Open activity" onPress={() => router.navigate("/activity")} />
            </View>
          ) : null}
        </Card>
      ) : <Card><Text style={s.soft}>Nothing is over its limit, and every entry has a category.</Text></Card>}

      <Agreed r={r} last={last} draft={draft} setDraft={setDraft} />
    </>
  );
}

function change(now: number, before: number, label: string, money: Money) {
  const diff = Math.round((now - before) * 100) / 100;
  return diff === 0 ? `Same as ${label}` : `${money.money(diff)} ${diff > 0 ? "more" : "less"} than ${label}`;
}

function Letter({ month }: { month: string }) {
  const api = bindApi();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function write() {
    setBusy(true);
    setError(null);
    try { setText((await api<{ text: string }>("/planning/review", { method: "PUT", body: { month } })).text); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't write it. Try again."); }
    finally { setBusy(false); }
  }
  if (text) return <Card style={{ marginTop: 10 }}><Text style={{ fontSize: 15, lineHeight: 23 }}>{text}</Text></Card>;
  return (
    <>
      <Button small kind="soft" icon="file-text" title="Tell me in words" onPress={() => void write()} busy={busy} style={{ marginTop: 10 }} />
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
    </>
  );
}

function Agreed({ r, last, draft, setDraft }: { r: MonthReview; last: string; draft: ReviewDrafts[string]; setDraft: (d: ReviewDrafts[string]) => void }) {
  const api = bindApi();
  const qc = useQueryClient();
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { notes, agreed } = draft ?? r;
  const edit = (d: Partial<{ notes: string; agreed: string[] }>) => { setError(null); setDraft({ notes, agreed, ...d }); };

  function add() {
    const text = next.trim();
    if (!text) return;
    if (agreed.length >= 10) return setError("Ten is the most for one month.");
    edit({ agreed: [...agreed, text] });
    setNext("");
  }
  async function save() {
    // Something typed but not added yet is meant to be kept too.
    const list = next.trim() && agreed.length < 10 ? [...agreed, next.trim()] : agreed;
    setBusy(true);
    setError(null);
    try {
      await api("/planning/review", { method: "POST", body: { month: r.month, notes, agreed: list } });
      setNext("");
      await qc.invalidateQueries({ queryKey: qk.planning("review") });
      setDraft(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {r.lastAgreed.length ? (
        <>
          <SectionTitle>Agreed in {last}</SectionTitle>
          <Card style={{ gap: 8 }}>{r.lastAgreed.map((a) => <Text key={a} style={{ fontSize: 15, lineHeight: 22 }}>{a}</Text>)}</Card>
        </>
      ) : null}
      <SectionTitle>What we agreed</SectionTitle>
      <Card style={{ padding: 0 }}>
        {agreed.map((a, i) => (
          <View key={`${i}-${a}`} style={[s.agreed, i > 0 && kit.divider]}>
            <Text style={{ flex: 1, fontSize: 15, lineHeight: 22 }}>{a}</Text>
            {r.canEdit ? <IconButton plain icon="x" label={`Remove ${a}`} color={colors.inkFaint} onPress={() => edit({ agreed: agreed.filter((_, at) => at !== i) })} /> : null}
          </View>
        ))}
        {!r.canEdit && !agreed.length ? <Text style={[s.soft, { padding: 16 }]}>Nothing written down yet.</Text> : null}
        {r.canEdit ? (
          <View style={[s.add, agreed.length > 0 && kit.divider]}>
            <TextInput style={[kit.input, { flex: 1, minWidth: 0 }]} value={next} onChangeText={setNext} onSubmitEditing={add} submitBehavior="submit" returnKeyType="done" maxLength={200}
              placeholder="Eat out once a week" placeholderTextColor={colors.inkFaint} accessibilityLabel="Something you agreed" />
            <Button small kind="soft" title="Add" onPress={add} disabled={!next.trim()} />
          </View>
        ) : null}
      </Card>
      {r.canEdit || notes ? <Text style={[kit.label, { marginTop: 18 }]}>Notes</Text> : null}
      {r.canEdit ? (
        <>
          <TextInput style={[kit.input, { minHeight: 110, textAlignVertical: "top" }]} multiline maxLength={4000} value={notes} onChangeText={(t) => edit({ notes: t })} accessibilityLabel="Notes" />
          {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
          <Button title="Save" onPress={() => void save()} busy={busy} disabled={!draft && !next.trim()} style={{ marginTop: 14 }} />
        </>
      ) : notes ? <Card><Text style={{ fontSize: 15, lineHeight: 22 }}>{notes}</Text></Card> : null}
      {r.saved && !draft ? <Note>Saved{r.updatedBy ? ` by ${r.updatedBy}` : ""}. Everyone in this tracker sees it.</Note> : null}
    </>
  );
}

const s = StyleSheet.create({
  soft: { fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  error: { color: colors.red, fontSize: 14, marginTop: 10 },
  sort: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 },
  agreed: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 16, paddingRight: 6, paddingVertical: 6 },
  add: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12 },
});
