import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { qk } from "@/lib/query";
import { usePeriod } from "@/lib/period";
import { shiftAnchor, canNavigate } from "@/lib/dates";
import { Button, Card, Chip, ChipRow, DeepPanel, Loading, Progress, SectionTitle, TextLink } from "@/components/ui";
import { Sparkline } from "@/components/sparkline";
import { PeriodBar } from "@/components/period-bar";
import { colors, fonts, kit } from "@/lib/theme";
import type { Budget, NetWorthPoint } from "@/lib/types";
import { FinancialPosition } from "@/components/financial-position";

type Totals = { income: number; expense: number };

export default function Insights() {
  const api = bindApi();
  const { data, loading, reload, money } = useApp();
  const [original,setOriginal]=useState(false);
  const nw = useQuery({ queryKey: qk.netWorth(), queryFn: () => api<{ series: NetWorthPoint[] }>("/analytics/net-worth") });
  const bq = useQuery({ queryKey: qk.budgets(), queryFn: () => api<{ budgets: Budget[] }>("/budgets") });
  const range = usePeriod((st) => st.range);
  const anchor = usePeriod((st) => st.anchor);
  const prevAnchor = shiftAnchor(range, anchor, -1);
  const cmp = useQuery({
    queryKey: ["range-totals", range, prevAnchor],
    queryFn: () => api<{ totals: Totals; soFar?: Totals | null; label?: string | null }>(`/analytics/range-totals?range=${range}&date=${prevAnchor}`),
    enabled: canNavigate(range),
  });

  const stats = useMemo(() => {
    const txns = data?.transactions ?? [];
    const income = data?.summary?.income ?? txns.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const expense = data?.summary?.expense ?? txns.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const cats = new Map<string, { name: string; color: string; amount: number }>();
    for (const t of txns) {
      if (t.type !== "expense") continue;
      const name = t.category?.name ?? "Uncategorized";
      const color = t.category?.color ?? colors.inkSoft;
      const cur = cats.get(name) ?? { name, color, amount: 0 };
      cur.amount += t.amount;
      cats.set(name, cur);
    }
    return { income, expense, net: income - expense, byCategory: [...cats.values()].sort((a, b) => b.amount - a.amount) };
  }, [data]);

  const [setting, setSetting] = useState(false);
  const [catId, setCatId] = useState<string | null>(null);
  const [amt, setAmt] = useState("");
  const [busy, setBusy] = useState(false);

  async function saveBudget() {
    const v = parseFloat(amt.replace(",", "."));
    if (!catId || !v) return;
    setBusy(true);
    try {
      await api("/budgets", { method: "POST", body: { categoryId: catId, amount: v } });
      setSetting(false);
      setCatId(null);
      setAmt("");
      await bq.refetch();
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
    }
  }
  async function delBudget(categoryId: string) {
    await api(`/budgets/${categoryId}`, { method: "DELETE" });
    await bq.refetch();
  }

  if (!data) return <Loading />;
  const prev = cmp.data?.totals;
  // While the period is running, the server compares the same days of the one before.
  const now = cmp.data?.soFar ?? stats;
  const against = cmp.data?.label ?? "last";
  const incomeDelta = prev && prev.income > 0 ? ((now.income - prev.income) / prev.income) * 100 : null;
  const expenseDelta = prev && prev.expense > 0 ? ((now.expense - prev.expense) / prev.expense) * 100 : null;
  const max = stats.byCategory[0]?.amount ?? 1;
  const series = nw.data?.series ?? [];
  const budgets = bq.data?.budgets ?? [];
  const expenseCats = data.categories.filter((c) => c.kind === "expense");

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => {
              reload();
              nw.refetch();
              bq.refetch();
            }}
            tintColor={colors.green}
          />
        }
      >
        <Text style={[kit.pageTitle, { marginBottom: 14 }]} accessibilityRole="header">Insights</Text>
        {data.finance?.report && <FinancialPosition finance={data.finance} original={original} toggle={()=>setOriginal(!original)}/>}
        {(!data.finance?.report || original) && <>

        <View style={{ marginBottom: 12 }}><PeriodBar /></View>

        {series.length >= 2 ? (
          <DeepPanel>
            <Text style={s.deepSoft}>Net worth</Text>
            <Text style={s.worth} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{money.balance(series[series.length - 1].value)}</Text>
            <View style={{ marginTop: 14 }}><Sparkline values={series.map((p) => p.value)} height={96} /></View>
          </DeepPanel>
        ) : null}

        <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
          <Stat label="Income" value={money.money(stats.income)} delta={incomeDelta != null ? { pct: incomeDelta, good: incomeDelta >= 0, against } : undefined} />
          <Stat label="Spent" value={money.money(stats.expense)} delta={expenseDelta != null ? { pct: expenseDelta, good: expenseDelta <= 0, against } : undefined} />
        </View>
        <Card style={{ marginTop: 10, gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
            <Text style={s.cardLabel}>Net this period</Text>
            <Text style={[s.statValue, { color: stats.net >= 0 ? colors.green : colors.red }]}>{money.signed(stats.net)}</Text>
          </View>
          {/* Money in against money out, on one scale. */}
          <Flow label="In" value={stats.income} max={Math.max(stats.income, stats.expense)} color={colors.flowIn} />
          <Flow label="Out" value={stats.expense} max={Math.max(stats.income, stats.expense)} color={colors.flowOut} />
        </Card>

        <SectionTitle>Spending by category</SectionTitle>
        <Card style={{ padding: 0 }}>
          {stats.byCategory.length === 0 ? (
            <Text style={s.empty}>No spending yet this period.</Text>
          ) : (
            stats.byCategory.map((c, i) => {
              return (
                <View key={c.name} style={[{ paddingVertical: 14, paddingHorizontal: 16 }, i > 0 && kit.divider]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 9 }}>
                    <Text style={s.catName}>{c.name}</Text>
                    <Text style={s.catAmount}>{money.money(c.amount)}</Text>
                  </View>
                  <Progress percent={Math.max(4, (c.amount / max) * 100)} color={c.color} />
                </View>
              );
            })
          )}
        </Card>

        <SectionTitle action={<TextLink icon={setting ? "x" : "plus"} title={setting ? "Close" : "Set"} onPress={() => setSetting((v) => !v)} />}>Budgets</SectionTitle>
        <Card style={{ padding: 0 }}>
          {setting ? (
            <View style={{ padding: 16, gap: 14, borderBottomWidth: budgets.length ? 1 : 0, borderBottomColor: colors.border }}>
              <ChipRow>
                {expenseCats.map((c) => <Chip key={c.id} label={c.name} color={c.color} active={catId === c.id} onPress={() => setCatId(c.id)} />)}
              </ChipRow>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput style={s.input} value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder="Monthly limit" placeholderTextColor={colors.inkFaint} />
                <Button title="Save" onPress={saveBudget} busy={busy} />
              </View>
            </View>
          ) : null}
          {budgets.length === 0 && !setting ? (
            <Text style={s.empty}>No budgets set. Tap "Set" to add one.</Text>
          ) : (
            budgets.map((b, i) => {
              const ratio = b.budget > 0 ? b.spent / b.budget : 0;
              const over = ratio > 1;
              return (
                <View key={b.categoryId} style={[{ padding: 16 }, i > 0 && kit.divider]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 9 }}>
                    <Text style={s.catName}>{b.name}</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <Text style={[s.catAmount, over && { color: colors.red }]}>
                        {money.money(b.spent)} / {money.money(b.budget)}
                      </Text>
                      <Pressable onPress={() => delBudget(b.categoryId)} hitSlop={14} accessibilityRole="button" accessibilityLabel={`Remove the ${b.name} budget`}>
                        <Feather name="trash-2" size={16} color={colors.inkFaint} />
                      </Pressable>
                    </View>
                  </View>
                  <Progress percent={ratio * 100} color={over ? colors.red : b.color} label={`${b.name} budget used`} />
                </View>
              );
            })
          )}
        </Card>
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

function Flow({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Text style={[s.cardLabel, { width: 28 }]}>{label}</Text>
      <View style={{ flex: 1 }}><Progress percent={max > 0 ? (value / max) * 100 : 0} color={color} /></View>
    </View>
  );
}

function Stat({ label, value, delta }: { label: string; value: string; delta?: { pct: number; good: boolean; against: string } }) {
  return (
    <Card style={{ flex: 1, minWidth: 0, gap: 4 }}>
      <Text style={s.cardLabel}>{label}</Text>
      <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{value}</Text>
      {delta ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Feather name={delta.pct >= 0 ? "trending-up" : "trending-down"} size={14} color={delta.good ? colors.green : colors.red} />
          <Text style={{ flexShrink: 1, fontSize: 13, fontWeight: "500", color: delta.good ? colors.green : colors.red }}>{Math.abs(Math.round(delta.pct))}% vs {delta.against}</Text>
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  deepSoft: { fontSize: 15, fontWeight: "500", color: colors.deepInk },
  worth: { fontFamily: fonts.display, fontSize: 42, letterSpacing: -1.6, color: "#ffffff", marginTop: 4, fontVariant: ["tabular-nums"] },
  cardLabel: { fontSize: 14, color: colors.inkSoft },
  statValue: { fontSize: 21, fontWeight: "600", letterSpacing: -0.5, color: colors.ink, fontVariant: ["tabular-nums"] },
  catName: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: "500", color: colors.ink },
  catAmount: { fontSize: 15, fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
  empty: { color: colors.inkSoft, fontSize: 15, padding: 18 },
  input: { ...kit.input, flex: 1, minWidth: 0 },
});
