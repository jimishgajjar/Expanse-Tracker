import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { bindApi } from "@/lib/api";
import { Card, DeepPanel, ErrorView, IconBubble, IconButton, Loading, SectionTitle, TextLink } from "@/components/ui";
import { TxRow } from "@/components/tx-row";
import { PeriodBar } from "@/components/period-bar";
import { Sparkline } from "@/components/sparkline";
import { usePeriod } from "@/lib/period";
import { colors, fonts, kit, radius } from "@/lib/theme";
import { PaydayPrompt } from "@/components/goal-saving";
import { HomeCards } from "@/components/home-cards";
import { BrandMark } from "@/components/brand";
import { shortDay } from "@/lib/cards";
import { FinancialPosition } from "@/components/financial-position";

export default function Home() {
  const { data, loading, error, reload, money, signOut } = useApp();
  const user = useAuth((st) => st.user);
  const router = useRouter();
  const [original,setOriginal]=useState(false);
  const periodLabel = usePeriod((st) => st.label);

  const summary = useMemo(() => {
    if(data?.summary) return data.summary;
    const txns = data?.transactions ?? [];
    const income = txns.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const expense = txns.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const balance = (data?.accounts ?? []).filter((a) => !a.archived).reduce((s, a) => s + a.balance, 0);
    return { income, expense, net: income - expense, balance };
  }, [data]);

  const spending = useMemo(() => {
    const cats = new Map<string, { id: string | null; name: string; icon?: string | null; color: string; amount: number }>();
    for (const t of data?.transactions ?? []) {
      if (t.type !== "expense") continue;
      const name = t.category?.name ?? "Uncategorized";
      const color = t.category?.color ?? "#9b9a97";
      const cur = cats.get(name) ?? { id: t.categoryId, name, icon: t.category?.icon, color, amount: 0 };
      cur.amount += t.amount;
      cats.set(name, cur);
    }
    return [...cats.values()].sort((a, b) => b.amount - a.amount);
  }, [data]);

  // Money in and out added up day by day, for the line on the balance panel.
  const trend = useMemo(() => {
    const days = new Map<string, number>();
    for (const t of data?.transactions ?? []) days.set(t.date, (days.get(t.date) ?? 0) + (t.type === "income" ? t.amount : -t.amount));
    const points = [0];
    for (const [, n] of [...days].sort((a, b) => a[0].localeCompare(b[0]))) points.push(points[points.length - 1] + n);
    return points;
  }, [data]);

  if (!data) {
    if (error) return <ErrorView message={error} onRetry={reload} onSignOut={signOut} />;
    return <Loading />;
  }

  // Credit cards have their own section below; they still count in the balance.
  const accounts = data.accounts.filter((a) => !a.archived && a.type !== "card");
  const anyCards = data.accounts.some((a) => a.type === "card" && !a.archived);
  const canEdit = data.workspaces.find((w) => w.id === data.activeWorkspaceId)?.role !== "viewer";
  const accountCount = data.summary ? data.accounts.length : data.accounts.filter((a) => !a.archived).length;
  const spent = spending.reduce((n, c) => n + c.amount, 0) || 1;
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
          <BrandMark size={30} color={colors.green} />
          <Text style={s.ws} numberOfLines={1}>{workspaceName}</Text>
          <IconButton icon="settings" label="Settings" onPress={() => router.push("/settings")} />
        </View>
        <Text style={kit.pageTitle} accessibilityRole="header">Overview</Text>
        <Text style={s.pageHint}>Your balances, recent activity, and what comes next.</Text>

        {canEdit ? <PaydayPrompt money={money} /> : null}
        {data.finance?.report && <FinancialPosition finance={data.finance} original={original} toggle={()=>setOriginal(!original)}/>}
        {(!data.finance?.report || original) && <><View style={{ marginBottom: 12 }}>
          <PeriodBar />
        </View>

        <DeepPanel>
          <Text style={s.deepLabel}>Current position</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
            {money.balance(summary.balance)}
          </Text>
          <Text style={s.deepSoft}>
            Across {accountCount} {accountCount === 1 ? "account" : "accounts"}, all dates
          </Text>
          {trend.length > 3 ? (
            <View style={{ marginTop: 14 }}>
              <Sparkline values={trend} />
              <Text style={[s.deepSoft, { fontSize: 12, marginTop: 4 }]}>Money in and out, {periodLabel}</Text>
            </View>
          ) : null}
          {data.safe ? <SafeToSpend safe={data.safe} money={money} /> : null}
        </DeepPanel>

        <View style={s.tiles}>
          <Tile label="Income" value={money.money(summary.income)} hint="this period" />
          <Tile label="Spent" value={money.money(summary.expense)} hint="this period" />
          <Tile label={summary.net < 0 ? "Overspent" : "Kept"} value={money.money(Math.abs(summary.net))} mint={summary.net >= 0} warn={summary.net < 0}
            hint={summary.net < 0 ? "over income" : summary.income > 0 ? `${Math.round((summary.net / summary.income) * 100)}% of income` : "No income yet"} />
        </View>

        {spending.length > 0 ? (
          <>
            <SectionTitle action={<TextLink title="Insights" onPress={() => router.navigate("/insights")} />}>Where it went</SectionTitle>
            <Card style={{ padding: 0 }}>
              <View style={s.split} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {spending.slice(0, 5).map((c) => <View key={c.name} style={{ flex: c.amount, minWidth: 4, backgroundColor: c.color }} />)}
                {spending.length > 5 ? <View style={{ flex: spending.slice(5).reduce((n, c) => n + c.amount, 0), minWidth: 4, backgroundColor: colors.borderStrong }} /> : null}
              </View>
              {spending.slice(0, 5).map((c) => (
                <Pressable key={c.name} disabled={!c.id} onPress={() => router.push(`/category/${c.id}`)} accessibilityRole="button" accessibilityLabel={`${c.name}, ${money.money(c.amount)}`}
                  style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.hover }]}>
                  <IconBubble icon={c.icon} label={c.name} color={c.color} size={36} />
                  <Text style={s.rowName} numberOfLines={1}>{c.name}</Text>
                  <Text style={s.rowShare}>{Math.round((c.amount / spent) * 100)}%</Text>
                  <Text style={s.rowAmount}>{money.money(c.amount)}</Text>
                </Pressable>
              ))}
            </Card>
          </>
        ) : null}

        <SectionTitle action={canEdit ? <TextLink title="Add" icon="plus" onPress={() => router.push("/account-form")} /> : undefined}>Accounts</SectionTitle>
        <Card style={{ padding: 0 }}>
          {accounts.length === 0 ? <Text style={s.empty}>No accounts yet.</Text> : accounts.map((a, i) => (
            <Pressable key={a.id} onPress={() => router.push(`/account/${a.id}`)} accessibilityRole="link"
              style={({ pressed }) => [s.row, { minHeight: 68 }, i > 0 && kit.divider, pressed && { backgroundColor: colors.hover }]}>
              <IconBubble icon={a.icon} label={a.name} color={a.color} size={42} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.accountName} numberOfLines={1}>{a.name}</Text>
                <Text style={s.accountType}>{a.type}</Text>
              </View>
              <Text style={[s.accountBalance, a.balance < 0 && { color: colors.red }]}>{money.balance(a.balance)}</Text>
            </Pressable>
          ))}
        </Card>

        <HomeCards any={anyCards} canEdit={canEdit} money={money} />

        <SectionTitle action={recent.length ? <TextLink title="See all" onPress={() => router.navigate("/activity")} /> : undefined}>Recent</SectionTitle>
        <Card style={{ padding: 0 }}>
          {recent.length === 0 ? (
            <Text style={s.empty}>No transactions in this period yet.</Text>
          ) : (
            recent.map((t, i) => (
              <View key={t.id} style={i > 0 ? kit.divider : undefined}>
                <TxRow tx={t} fmt={money} />
              </View>
            ))
          )}
        </Card>
        </>}
        {data.finance && !data.finance.report ? <View style={{ marginTop: 28 }}><FinancialPosition finance={data.finance} original={original} toggle={()=>setOriginal(!original)}/></View> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

type Fmt = ReturnType<typeof useApp>["money"];

/** One number for the days until payday, with the sum behind it a tap away. */
function SafeToSpend({ safe, money }: { safe: NonNullable<NonNullable<ReturnType<typeof useApp>["data"]>["safe"]>; money: Fmt }) {
  const [open, setOpen] = useState(false);
  const low = safe.safe < 0;
  return (
    <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={s.safe}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.deepSoft}>{low ? "Short" : "Safe to spend"} until {safe.basis === "income" ? `payday, ${shortDay(safe.payday)}` : "the end of the month"}</Text>
          <Text style={s.safeValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{money.money(safe.safe)}</Text>
          {!low ? <Text style={s.deepSoft}>about {money.money(safe.perDay)} a day for {safe.days} {safe.days === 1 ? "day" : "days"}</Text> : null}
        </View>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.deepInk} />
      </View>
      {open ? (
        <Text style={[s.deepSoft, { marginTop: 8, lineHeight: 19 }]}>
          {money.balance(safe.available)} in your everyday accounts, minus {money.money(safe.bills)} for {safe.billCount} {safe.billCount === 1 ? "bill" : "bills"} due before then
          {safe.cards > 0 ? ` and ${money.money(safe.cards)} owed on credit cards` : ""}.
          {low ? " That's more than you have: move money in or hold off on spending." : ""}
        </Text>
      ) : null}
    </Pressable>
  );
}

function Tile({ label, value, hint, mint = false, warn = false }: { label: string; value: string; hint: string; mint?: boolean; warn?: boolean }) {
  const soft = mint ? colors.mintInk : colors.inkSoft;
  return (
    <View style={[s.tile, mint && { backgroundColor: colors.greenSoft, borderColor: colors.greenSoft }]}>
      <Text style={{ fontSize: 13, fontWeight: "500", color: soft }} numberOfLines={1}>{label}</Text>
      <Text style={[s.tileValue, { color: warn ? colors.red : mint ? colors.mintInk : colors.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{value}</Text>
      <Text style={{ fontSize: 12, color: soft }} numberOfLines={1}>{hint}</Text>
    </View>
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
  header: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  ws: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.ink },
  pageHint: { fontSize: 15, color: colors.inkSoft, marginTop: 4, marginBottom: 18, lineHeight: 21 },
  deepLabel: { fontSize: 15, fontWeight: "500", color: colors.deepInk },
  deepSoft: { fontSize: 13, color: colors.deepInk, opacity: 0.85 },
  heroValue: { fontFamily: fonts.display, fontSize: 46, letterSpacing: -1.8, color: "#ffffff", marginTop: 4, marginBottom: 4, fontVariant: ["tabular-nums"] },
  safe: { marginTop: 16, backgroundColor: "rgba(255,255,255,0.09)", borderRadius: 18, paddingHorizontal: 16, paddingVertical: 13 },
  safeValue: { fontSize: 24, fontWeight: "600", color: "#ffffff", letterSpacing: -0.6, marginVertical: 2, fontVariant: ["tabular-nums"] },
  tiles: { flexDirection: "row", gap: 8, marginTop: 10 },
  tile: { flex: 1, minWidth: 0, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardEdge, borderRadius: radius.lg, padding: 12, gap: 4 },
  tileValue: { fontSize: 17, fontWeight: "600", letterSpacing: -0.4, fontVariant: ["tabular-nums"] },
  split: { flexDirection: "row", height: 14, gap: 2, margin: 16, marginBottom: 8, borderRadius: 7, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8 },
  rowName: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: "500", color: colors.ink },
  rowShare: { fontSize: 13, color: colors.inkSoft, fontVariant: ["tabular-nums"] },
  rowAmount: { fontSize: 15, fontWeight: "600", color: colors.ink, textAlign: "right", minWidth: 84, fontVariant: ["tabular-nums"] },
  accountName: { fontSize: 15, fontWeight: "600", color: colors.ink },
  accountType: { fontSize: 13, color: colors.inkSoft, textTransform: "capitalize", marginTop: 1 },
  accountBalance: { fontSize: 16, fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
  empty: { color: colors.inkSoft, fontSize: 15, padding: 18 },
  banner: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 14 },
  bannerText: { flex: 1, fontSize: 14, color: colors.ink },
  bannerAction: { fontSize: 14, fontWeight: "600", color: colors.green },
});
