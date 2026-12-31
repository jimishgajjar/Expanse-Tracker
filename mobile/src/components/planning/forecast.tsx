import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Text } from "@/components/text";
import { Button, Card, DeepPanel, Empty, SectionTitle, Segmented } from "@/components/ui";
import { Choice, Field } from "@/components/form";
import { Sparkline } from "@/components/sparkline";
import { Line, Note, Waiting, deep, type Money } from "@/components/planning/parts";
import { bindApi } from "@/lib/api";
import { shortDay } from "@/lib/cards";
import { formatDay } from "@/lib/format";
import { qk } from "@/lib/query";
import { useApp } from "@/lib/store";
import { colors, kit } from "@/lib/theme";
import type { ForecastView } from "@/lib/types";

type Days = "30" | "60" | "90";
const FIRST = 6;

export function ForecastSection({ money, canEdit }: { money: Money; canEdit: boolean }) {
  const api = bindApi();
  const { data } = useApp();
  const [days, setDays] = useState<Days>("30");
  const [account, setAccount] = useState("");
  const [all, setAll] = useState(false);
  const accounts = (data?.accounts ?? []).filter((a) => !a.archived);
  const q = useQuery({
    queryKey: qk.planning("forecast", days, account),
    queryFn: () => api<{ forecast: ForecastView | null }>(`/planning/forecast?days=${days}${account ? `&account=${encodeURIComponent(account)}` : ""}`),
    // Entries added since the last look change every figure here.
    refetchOnMount: "always", placeholderData: keepPreviousData,
  });
  const f = q.data?.forecast;
  const name = accounts.find((a) => a.id === account)?.name;

  return (
    <View style={{ gap: 14 }}>
      <Segmented options={[{ value: "30", label: "30 days" }, { value: "60", label: "60 days" }, { value: "90", label: "90 days" }]} value={days} onChange={setDays} />
      {accounts.length > 1 ? (
        <Choice label="Account" value={account} onChange={setAccount} options={[{ value: "", label: "All accounts" }, ...accounts.map((a) => ({ value: a.id, label: a.name }))]} />
      ) : null}
      {accounts.length === 0 ? <Empty icon="credit-card" text="Add an account to see what your balance should look like." /> : !f ? <Waiting failed={q.error} onRetry={() => void q.refetch()} /> : (
        <View style={q.isPlaceholderData && { opacity: 0.6 }}>
          <DeepPanel>
            <Text style={deep.soft}>{name ?? "All accounts"} on {shortDay(f.end)}</Text>
            <Text style={deep.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{money.balance(f.closing)}</Text>
            <Text style={deep.soft}>{f.closing === f.opening ? "Same as today" : `${money.money(f.closing - f.opening)} ${f.closing < f.opening ? "less" : "more"} than today, ${money.balance(f.opening)}`}</Text>
            <View style={{ marginTop: 16 }}><Sparkline values={f.series} height={96} /></View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={deep.soft}>Today</Text><Text style={deep.soft}>{shortDay(f.end)}</Text>
            </View>
          </DeepPanel>

          <Card style={{ padding: 0, marginTop: 10 }}>
            <Line first label="Lowest point" detail={f.lowest.date === f.start ? "Today" : formatDay(f.lowest.date)} value={money.balance(f.lowest.amount)} color={f.lowest.amount < 0 ? colors.red : undefined} />
            {f.lowestCash && f.lowestCash.amount !== f.lowest.amount ? (
              <Line label="Lowest in bank and cash" detail={f.lowestCash.date === f.start ? "Today" : formatDay(f.lowestCash.date)} value={money.balance(f.lowestCash.amount)} color={f.lowestCash.amount < 0 ? colors.red : undefined} />
            ) : null}
            {f.spare ? (
              <Line label={f.spare.amount < 0 ? "Short by" : "Extra you could spend"} detail={spareDetail(f.spare, money)}
                value={money.money(f.spare.amount)} color={f.spare.amount < 0 ? colors.red : colors.green} />
            ) : null}
          </Card>
          {!f.hasIncome ? <Note>No income is scheduled in these {days} days, so your pay isn&apos;t counted. Add it as a repeating income in Subscriptions & bills to include it.</Note> : null}

          <SectionTitle>Coming up</SectionTitle>
          <Upcoming f={f} money={money} all={all} onAll={() => setAll(true)} />

          {f.missing.length ? (
            <>
              <SectionTitle>Maybe missing</SectionTitle>
              <Card style={{ padding: 0 }}>
                {f.missing.map((m, i) => <Line key={m.label + m.account + m.around} first={i === 0} label={m.label} detail={`${m.account}, seen most months`} value={`around ${shortDay(m.around)}`} />)}
              </Card>
              <Note>These look like monthly bills but aren&apos;t scheduled, so they aren&apos;t in the forecast.</Note>
            </>
          ) : null}

          {f.everyday.length ? (
            <>
              <SectionTitle>Everyday spending</SectionTitle>
              <Text style={[s.soft, { marginTop: -6, marginBottom: 12 }]}>Groceries, fuel and other things with no due date. {f.everydayTotal > 0 ? `This takes ${money.money(f.everydayTotal)} off over these ${days} days.` : "The forecast takes this off each day."}</Text>
              <Card style={{ padding: 0 }}>
                {f.everyday.map((e, i) => <Everyday key={`${e.id}-${e.version}`} entry={e} first={i === 0} money={money} canEdit={canEdit} />)}
              </Card>
            </>
          ) : null}
          {f.notes.length ? <View style={{ marginTop: 18 }}>{f.notes.map((n) => <Note key={n}>{n}</Note>)}</View> : null}
        </View>
      )}
    </View>
  );
}

function spareDetail(spare: NonNullable<ForecastView["spare"]>, money: Money) {
  const kept = [spare.reserved > 0 ? `${money.money(spare.reserved)} for goals` : "", spare.buffer > 0 ? `${money.money(spare.buffer)} you always keep` : ""].filter(Boolean);
  return kept.length ? `After ${kept.join(" and ")}` : "From your bank and cash accounts";
}

function Upcoming({ f, money, all, onAll }: { f: ForecastView; money: Money; all: boolean; onAll: () => void }) {
  const events = f.days.flatMap((d) => d.events.map((e) => ({ ...e, date: d.date })));
  if (!events.length) return <Card><Text style={s.soft}>No bills or income are scheduled in this period.</Text></Card>;
  const shown = all ? events : events.slice(0, FIRST);
  return (
    <>
      <Card style={{ padding: 0 }}>
        {shown.map((e, i) => (
          <Line key={e.key} first={i === 0} label={e.label} detail={`${formatDay(e.date)}, ${e.detail}`}
            value={e.amount === 0 ? "No change" : money.signed(e.amount)} color={e.amount > 0 ? colors.green : undefined} />
        ))}
      </Card>
      {shown.length < events.length ? <Button small kind="outline" title={`Show all ${events.length}`} onPress={onAll} style={{ marginTop: 10 }} /> : null}
    </>
  );
}

function Everyday({ entry, first, money, canEdit }: { entry: ForecastView["everyday"][number]; first: boolean; money: Money; canEdit: boolean }) {
  const api = bindApi();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [daily, setDaily] = useState(entry.daily ? String(entry.daily) : "");
  const [buffer, setBuffer] = useState(entry.buffer ? String(entry.buffer) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const clean = (t: string) => t.trim().replace(",", ".") || "0";
    if (![daily, buffer].every((t) => /^\d+(\.\d{1,2})?$/.test(clean(t)))) return setError("Enter amounts like 25 or 25.50.");
    setBusy(true);
    setError(null);
    try {
      await api("/planning/forecast", { method: "POST", body: { account: entry.id, daily: clean(daily), buffer: clean(buffer), version: entry.version } });
      setOpen(false);
      await qc.invalidateQueries({ queryKey: qk.planning("forecast") });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={!first && kit.divider}>
      <Pressable disabled={!canEdit} onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={s.everyday}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.name}>{entry.name}</Text>
          <Text style={s.soft}>{entry.set ? `${money.money(entry.daily)} a day, always keep ${money.money(entry.buffer)}` : "Not set yet"}</Text>
        </View>
        {canEdit ? <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.inkFaint} /> : null}
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 14 }}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Field half label="Spent a day" value={daily} onChangeText={setDaily} keyboardType="decimal-pad" placeholder="0.00" />
            <Field half label="Always keep" value={buffer} onChangeText={setBuffer} keyboardType="decimal-pad" placeholder="0.00" />
          </View>
          {error ? <Text style={{ color: colors.red, fontSize: 14 }} accessibilityRole="alert">{error}</Text> : null}
          <Button small title="Save" onPress={() => void save()} busy={busy} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  soft: { fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  name: { fontSize: 15, fontWeight: "500", color: colors.ink },
  everyday: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 16, paddingVertical: 10 },
});
