import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { bindApi } from "@/lib/api";
import { Card, ErrorView, IconBubble, Loading } from "@/components/ui";
import { TxRow } from "@/components/tx-row";
import { PeriodBar } from "@/components/period-bar";
import { DonutChart } from "@/components/donut-chart";
import { colors, fonts, radius } from "@/lib/theme";
import { HomeCards } from "@/components/home-cards";
import { BrandMark, Guilloche } from "@/components/brand";
import { shortDay } from "@/lib/cards";
import { FinancialPosition } from "@/components/financial-position";

export default function Home() {
  const { data, loading, error, reload, money, signOut } = useApp();
  const user = useAuth((st) => st.user);
  const router = useRouter();
  const [original,setOriginal]=useState(false);

  const summary = useMemo(() => {
    if(data?.summary) return data.summary;
    const txns = data?.transactions ?? [];
    const income = txns.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const expense = txns.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const balance = (data?.accounts ?? []).filter((a) => !a.archived).reduce((s, a) => s + a.balance, 0);
    return { income, expense, net: income - expense, balance };
  }, [data]);

  const spending = useMemo(() => {
    const cats = new Map<string, { name: string; color: string; amount: number }>();
    for (const t of data?.transactions ?? []) {
      if (t.type !== "expense") continue;
      const name = t.category?.name ?? "Uncategorized";
      const color = t.category?.color ?? "#9b9a97";
      const cur = cats.get(name) ?? { name, color, amount: 0 };
      cur.amount += t.amount;
      cats.set(name, cur);
    }
    return [...cats.values()].sort((a, b) => b.amount - a.amount);
  }, [data]);

  if (!data) {
    if (error) return <ErrorView message={error} onRetry={reload} onSignOut={signOut} />;
    return <Loading />;
  }

  // Credit cards have their own section below; they still count in the balance.
  const accounts = data.accounts.filter((a) => !a.archived && a.type !== "card");
  const anyCards = data.accounts.some((a) => a.type === "card" && !a.archived);
  const canEdit = data.workspaces.find((w) => w.id === data.activeWorkspaceId)?.role !== "viewer";
  const recent = data.transactions.slice(0, 8);
  const workspaceName = data.workspaces.find((w) => w.id === data.activeWorkspaceId)?.name ?? "Personal";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.green} />}
      >
        {user?.emailVerified === false ? <VerifyBanner /> : null}
        <View style={s.header}>
          <BrandMark size={28} color={colors.green} />
          <Text style={s.ws} numberOfLines={1}>{workspaceName}</Text>
        </View>
        <Text style={s.pageTitle} accessibilityRole="header">Overview</Text>
        <Text style={s.pageHint}>Your balances, recent activity, and what comes next.</Text>

        {data.finance && <FinancialPosition finance={data.finance} original={original} toggle={()=>setOriginal(!original)}/>}
        {(!data.finance?.report || original) && <><View style={{ marginBottom: 12 }}>
          <PeriodBar />
        </View>

        <View style={s.hero}>
          <Guilloche color={colors.brass} opacity={0.7} style={s.heroBand} />
          <Text style={s.heroLabel}>Current position</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {money.balance(summary.balance)}
          </Text>
          <Text style={s.heroHint}>
            Across {data.summary ? data.accounts.length : data.accounts.filter((a) => !a.archived).length} accounts, all dates
          </Text>
          <View style={s.heroFoot}>
            <Text style={s.heroHint}>Net this period</Text>
            <Text style={s.heroNet}>{money.signed(summary.net)}</Text>
          </View>
        </View>

        {/* This period as one hairline-divided ledger strip. */}
        <Card style={s.strip}>
          <View style={s.stripCell}>
            <Text style={s.summaryLabel} numberOfLines={1}>Income</Text>
            <Text style={[s.stripValue, { color: colors.green }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {money.money(summary.income)}
            </Text>
            <Text style={s.summaryHint} numberOfLines={1}>this period</Text>
          </View>
          <View style={[s.stripCell, s.stripDivider]}>
            <Text style={s.summaryLabel} numberOfLines={1}>Expenses</Text>
            <Text style={[s.stripValue, { color: colors.red }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {money.money(summary.expense)}
            </Text>
            <Text style={s.summaryHint} numberOfLines={1}>this period</Text>
          </View>
          <View style={[s.stripCell, s.stripDivider]}>
            <Text style={s.summaryLabel} numberOfLines={1}>Net</Text>
            <Text
              style={[s.stripValue, { color: summary.net >= 0 ? colors.green : colors.red }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {money.signed(summary.net)}
            </Text>
            <Text style={s.summaryHint} numberOfLines={1}>
              {summary.income > 0 ? `${Math.round((summary.net / summary.income) * 100)}% saved` : "this period"}
            </Text>
          </View>
        </Card>

        {data.safe ? (
          <Card style={{ marginTop: 8, gap: 3 }}>
            <Text style={s.summaryLabel}>Safe to spend until {data.safe.basis === "income" ? `payday, ${shortDay(data.safe.payday)}` : "the end of the month"}</Text>
            <Text style={[s.safeValue, data.safe.safe < 0 && { color: colors.red }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {money.balance(data.safe.safe)}
              {data.safe.safe >= 0 ? <Text style={s.safeDay}>  about {money.money(data.safe.perDay)} a day for {data.safe.days} {data.safe.days === 1 ? "day" : "days"}</Text> : null}
            </Text>
            <Text style={s.summaryHint}>
              {money.balance(data.safe.available)} in your everyday accounts, minus {money.money(data.safe.bills)} for {data.safe.billCount} {data.safe.billCount === 1 ? "bill" : "bills"} due before then
              {data.safe.cards > 0 ? ` and ${money.money(data.safe.cards)} owed on credit cards` : ""}.
              {data.safe.safe < 0 ? " That's more than you have: move money in or hold off on spending." : ""}
            </Text>
          </Card>
        ) : null}

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 24, marginBottom: 10 }}>
          <Text style={[s.section, { marginTop: 0, marginBottom: 0 }]}>Accounts</Text>
          <Pressable onPress={() => router.push("/account-form")} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Feather name="plus" size={16} color={colors.green} />
            <Text style={{ color: colors.green, fontSize: 13, fontWeight: "600" }}>Add</Text>
          </Pressable>
        </View>
        {accounts.map((a) => (
          <Pressable key={a.id} onPress={() => router.push(`/account/${a.id}`)}>
            <Card style={s.accountCard}>
              <IconBubble icon={a.icon} label={a.name} color={a.color} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.accountName} numberOfLines={1}>
                  {a.name}
                </Text>
                <Text style={s.accountType}>{a.type}</Text>
              </View>
              <Text style={[s.accountBalance, a.balance < 0 && { color: colors.red }]}>{money.balance(a.balance)}</Text>
            </Card>
          </Pressable>
        ))}

        <HomeCards any={anyCards} canEdit={canEdit} money={money} />

        <Text style={s.section}>Recent</Text>
        <Card style={{ padding: 0 }}>
          {recent.length === 0 ? (
            <Text style={s.empty}>No transactions this month yet.</Text>
          ) : (
            recent.map((t, i) => (
              <View key={t.id} style={i > 0 ? s.divider : undefined}>
                <TxRow tx={t} fmt={money} />
              </View>
            ))
          )}
        </Card>
        {spending.length > 0 ? (
          <>
            <Text style={s.section}>Spending by category</Text>
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                <DonutChart
                  data={spending.map((c) => ({ value: c.amount, color: c.color }))}
                  centerValue={money.money(summary.expense)}
                  centerLabel="spent"
                />
                <View style={{ flex: 1, gap: 9 }}>
                  {spending.slice(0, 5).map((c) => (
                    <View key={c.name} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.color }} />
                      <Text style={{ flex: 1, fontSize: 12, color: colors.ink }} numberOfLines={1}>{c.name}</Text>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: colors.ink }} numberOfLines={1}>{money.money(c.amount)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </Card>
          </>
        ) : null}
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

function VerifyBanner() {
  const api = bindApi();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function resend() {
    setBusy(true);
    try {
      await api("/auth/resend-verification", { method: "POST" });
      setSent(true);
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={s.banner}>
      <Feather name="mail" size={15} color={colors.yellow} />
      <Text style={s.bannerText}>{sent ? "Verification email sent." : "Verify your email to unlock sharing."}</Text>
      {!sent ? (
        <Pressable onPress={resend} disabled={busy} hitSlop={6}>
          <Text style={s.bannerAction}>{busy ? "…" : "Resend"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 },
  pageTitle: { fontFamily: fonts.display, fontSize: 28, letterSpacing: -0.8, color: colors.ink },
  pageHint: { fontSize: 12, color: colors.inkSoft, marginTop: 2, marginBottom: 14 },
  ws: { flex: 1, fontSize: 14, fontWeight: "600", color: colors.ink },
  hero: { backgroundColor: colors.deep, borderRadius: radius.lg, padding: 18, paddingTop: 34, overflow: "hidden" },
  heroBand: { position: "absolute", left: 0, right: 0, top: 0, height: 26 },
  heroLabel: { fontSize: 13, fontWeight: "500", color: colors.deepInk },
  heroHint: { fontSize: 12, color: colors.deepInk, opacity: 0.85 },
  heroFoot: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: "rgba(233,243,238,0.18)" },
  heroNet: { fontSize: 13, fontWeight: "600", color: colors.deepInk, fontVariant: ["tabular-nums"] },
  heroValue: { fontFamily: fonts.display, fontSize: 34, letterSpacing: -0.8, color: "#ffffff", marginTop: 4, marginBottom: 2 },
  strip: { flexDirection: "row", padding: 0, marginTop: 8 },
  stripCell: { flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 10, gap: 2 },
  stripDivider: { borderLeftWidth: 1, borderLeftColor: colors.border },
  stripValue: { fontSize: 14, fontWeight: "700", letterSpacing: -0.3, fontVariant: ["tabular-nums"] },
  summaryLabel: { fontSize: 12, color: colors.inkSoft },
  safeValue: { fontSize: 22, fontWeight: "700", color: colors.ink, letterSpacing: -0.4, fontVariant: ["tabular-nums"] },
  safeDay: { fontSize: 12, fontWeight: "400", color: colors.inkSoft, letterSpacing: 0 },
  summaryHint: { fontSize: 11, color: colors.inkFaint },
  section: { fontSize: 14, fontWeight: "600", color: colors.ink, marginTop: 18, marginBottom: 8 },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  accountCard: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 7, paddingVertical: 12 },
  accountName: { fontSize: 13, fontWeight: "600", color: colors.ink },
  accountType: { fontSize: 11, color: colors.inkSoft, textTransform: "capitalize" },
  accountBalance: { fontSize: 14, fontWeight: "700", color: colors.ink, fontVariant: ["tabular-nums"] },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  empty: { color: colors.inkSoft, fontSize: 14, padding: 16 },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 104,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.yellow + "18", borderRadius: radius.md, padding: 12, marginBottom: 14 },
  bannerText: { flex: 1, fontSize: 13, color: colors.ink },
  bannerAction: { fontSize: 13, fontWeight: "700", color: colors.yellow },
});
