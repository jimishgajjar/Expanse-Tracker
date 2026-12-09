import { useState } from "react";
import { Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View, type DimensionValue } from "react-native";
import { Text } from "@/components/text";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { dueLine, owedWord, refreshCards, shortDay, useCards } from "@/lib/cards";
import { Card as Panel, Loading } from "@/components/ui";
import { CardFace } from "@/components/card-face";
import { colors, radius } from "@/lib/theme";
import type { Card } from "@/lib/types";

/** Every credit card: what is owed, when it is due, and paying it. */
export default function Cards() {
  const api = bindApi();
  const { data, money, reload } = useApp();
  const router = useRouter();
  const { card: asked } = useLocalSearchParams<{ card?: string }>();
  const q = useCards();
  const [error, setError] = useState<string | null>(null);
  const cards = q.data?.cards ?? [];
  const role = data?.workspaces.find((w) => w.id === data.activeWorkspaceId)?.role;
  const canEdit = role !== "viewer";
  const archived = (data?.accounts ?? []).filter((a) => a.type === "card" && a.archived);

  const owed = cards.reduce((t, c) => t + Math.max(0, c.owed), 0);
  const next = cards.filter((c) => (c.status.remaining ?? 0) > 0 && c.status.due).sort((a, b) => a.status.due!.localeCompare(b.status.due!))[0];

  async function change(work: Promise<unknown>) {
    setError(null);
    try { await work; await Promise.all([reload(), refreshCards()]); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't confirm that. Check your connection and try again."); }
  }
  const archive = (id: string, value: boolean) => change(api(`/accounts/${id}/archive`, { method: "POST", body: { archived: value } }));
  function remove(c: Card) {
    const go = () => change(api(`/accounts/${c.id}`, { method: "DELETE" }));
    const text = "Every purchase and payment on this card will be deleted too. This can't be undone. Archive it instead to keep the history.";
    if (Platform.OS === "web") { if (window.confirm(`Delete "${c.name}"? ${text}`)) void go(); return; }
    Alert.alert(`Delete "${c.name}"?`, text, [{ text: "Cancel", style: "cancel" }, { text: "Delete card", style: "destructive", onPress: () => void go() }]);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={s.head}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
          <Feather name="chevron-left" size={26} color={colors.ink} />
        </Pressable>
        <Text style={s.title} accessibilityRole="header">Credit cards</Text>
        {canEdit ? (
          <Pressable onPress={() => router.push("/card-form")} hitSlop={12} accessibilityRole="button" accessibilityLabel="Add a card">
            <Feather name="plus" size={24} color={colors.green} />
          </Pressable>
        ) : <View style={{ width: 26 }} />}
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => void q.refetch()} tintColor={colors.green} />}>
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        {q.isLoading ? <View style={{ paddingTop: 60 }}><Loading /></View>
          : q.error && !q.data ? (
            <Panel>
              <Text style={s.error} accessibilityRole="alert">{q.error instanceof Error ? q.error.message : "Couldn't load your cards."}</Text>
              <Pressable onPress={() => void q.refetch()} style={{ marginTop: 10 }}><Text style={s.link}>Try again</Text></Pressable>
            </Panel>
          ) : cards.length === 0 ? (
            <Panel>
              <Text style={s.name}>No credit cards yet</Text>
              <Text style={[s.soft, { marginTop: 4 }]}>
                {canEdit ? "Add each card you use and what you owe on it now. Purchases then count on the day you make them, and paying the bill is never counted as spending twice." : "Someone who can edit this tracker can add cards here."}
              </Text>
              {canEdit ? <Pressable style={[s.primary, { marginTop: 14, alignSelf: "flex-start" }]} onPress={() => router.push("/card-form")}><Text style={s.primaryText}>Add a card</Text></Pressable> : null}
            </Panel>
          ) : (
            <>
              <Panel style={{ flexDirection: "row", padding: 0 }}>
                <View style={s.cell}>
                  <Text style={s.soft}>Owed on all cards</Text>
                  <Text style={[s.figure, owed > 0 && { color: colors.red }]} numberOfLines={1} adjustsFontSizeToFit>{money.money(owed)}</Text>
                </View>
                <View style={[s.cell, { borderLeftWidth: 1, borderLeftColor: colors.border }]}>
                  <Text style={s.soft}>Next payment</Text>
                  <Text style={s.figure} numberOfLines={1} adjustsFontSizeToFit>{next ? money.money(next.status.remaining!) : "None due"}</Text>
                  {next ? <Text style={s.soft} numberOfLines={2}>{next.name}, {next.status.overdue ? "was due" : "due"} {shortDay(next.status.due!)}</Text> : null}
                </View>
              </Panel>
              {cards.map((c) => {
                const st = c.status;
                const width: DimensionValue = `${Math.min(100, st.used ?? 0)}%`;
                return (
                  <Panel key={c.id} style={[{ gap: 12 }, asked === c.id ? { borderColor: colors.green } : {}]}>
                    {/* Tapping the card opens its purchases and payments, like tapping an account. */}
                    <Pressable onPress={() => router.push(`/account/${c.id}`)} accessibilityRole="link" accessibilityLabel={`See activity on ${c.name}`}>
                      <CardFace name={c.name} last4={c.last4} holder={c.holder} look={c.look} />
                    </Pressable>
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.name} onPress={() => router.push(`/account/${c.id}`)} accessibilityRole="link">{c.name}</Text>
                        <Text style={[s.soft, st.overdue && { color: colors.red, fontWeight: "600" }]}>{dueLine(c, money.money)}</Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={s.owed}>{money.money(c.owed)}</Text>
                        <Text style={s.soft}>{owedWord(c.owed)}</Text>
                      </View>
                    </View>
                    {st.used !== null ? (
                      <View>
                        <View style={s.track} accessibilityRole="progressbar" accessibilityLabel={`${c.name} limit used`} accessibilityValue={{ min: 0, max: 100, now: Math.min(100, st.used) }}>
                          <View style={[s.fill, { width, backgroundColor: st.used >= 80 ? colors.red : colors.green }]} />
                        </View>
                        <Text style={[s.soft, { marginTop: 4 }]}>{st.used}% of {money.money(c.limit!)} used, {money.money(Math.max(0, st.available!))} available</Text>
                      </View>
                    ) : null}
                    {st.difference !== null && st.difference !== 0 ? (
                      <Text style={s.note}>
                        Your {shortDay(st.close!)} bill is {money.money(st.difference)} {st.difference > 0 ? "more" : "less"} than what is recorded here.{" "}
                        {st.difference > 0 ? "Some purchases, interest or fees may be missing." : "A purchase may be recorded twice, or a payment or refund is missing."}
                      </Text>
                    ) : null}
                    {st.minimum !== null ? <Text style={s.soft}>Minimum payment {money.money(st.minimum)}. Paying only this leaves the rest to build interest.</Text> : null}
                    {st.interest !== null ? <Text style={s.soft}>Not paying the full amount by the due date costs about {money.money(st.interest)} a month in interest at {c.apr}%.</Text> : null}
                    {st.cashback ? <Text style={s.soft}>About {money.money(st.cashback)} cashback on purchases since the last statement.</Text> : null}
                    {st.difference === 0 ? <Text style={[s.soft, { color: colors.green }]}>Matches your {shortDay(st.close!)} bill.</Text> : null}
                    {canEdit ? (
                      <>
                        <View style={{ flexDirection: "row", gap: 8 }}>
                          <Pressable style={[s.primary, { flex: 1 }]} onPress={() => router.push(`/card-pay?id=${c.id}`)} accessibilityRole="button" accessibilityLabel={`Pay ${c.name}`}><Text style={s.primaryText}>Pay card</Text></Pressable>
                          <Pressable style={[s.button, { flex: 1 }]} onPress={() => router.push(`/add?account=${c.id}`)} accessibilityRole="button" accessibilityLabel={`Add a purchase on ${c.name}`}><Text style={s.buttonText}>Purchase</Text></Pressable>
                          {st.close ? <Pressable style={[s.button, { flex: 1 }]} onPress={() => router.push(`/card-bill?id=${c.id}`)} accessibilityRole="button" accessibilityLabel={`Enter the bill for ${c.name}`}><Text style={s.buttonText}>Enter bill</Text></Pressable> : null}
                        </View>
                        <View style={s.links}>
                          <Pressable onPress={() => router.push(`/card-form?id=${c.id}`)} hitSlop={8} style={s.linkTap}><Text style={s.link}>Edit</Text></Pressable>
                          <Pressable onPress={() => router.push(`/account/${c.id}`)} hitSlop={8} style={s.linkTap}><Text style={s.link}>All activity</Text></Pressable>
                          <Pressable onPress={() => void archive(c.id, true)} hitSlop={8} style={s.linkTap}><Text style={s.link}>Archive</Text></Pressable>
                          <Pressable onPress={() => remove(c)} hitSlop={8} style={s.linkTap} accessibilityLabel={`Delete ${c.name}`}><Text style={[s.link, { color: colors.red }]}>Delete</Text></Pressable>
                        </View>
                      </>
                    ) : null}
                  </Panel>
                );
              })}
            </>
          )}
        {archived.length > 0 ? (
          <>
            <Text style={s.section}>Archived cards</Text>
            <Panel style={{ padding: 0 }}>
              {archived.map((a, i) => (
                <View key={a.id} style={[s.archived, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                  <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => router.push(`/account/${a.id}`)}>
                    <Text style={s.name} numberOfLines={1}>{a.name}</Text>
                    <Text style={s.soft}>{money.money(a.balance)} {owedWord(-a.balance)}</Text>
                  </Pressable>
                  {canEdit ? <Pressable onPress={() => void archive(a.id, false)} hitSlop={8} style={s.linkTap}><Text style={s.link}>Restore</Text></Pressable> : null}
                </View>
              ))}
            </Panel>
          </>
        ) : null}
        {cards.length > 0 ? (
          <Text style={s.soft}>
            You&apos;re reminded to enter each new bill the day after the statement day, then 3 days before it is due, on the due day, and once if it is late. Turn on &ldquo;Upcoming bills, card payments and income&rdquo; in Settings.
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 8 },
  title: { fontSize: 18, color: colors.ink, fontFamily: "SourceSerif4_600SemiBold" },
  section: { fontSize: 13, fontWeight: "700", color: colors.inkSoft, marginTop: 8 },
  cell: { flex: 1, minWidth: 0, padding: 14, gap: 2 },
  figure: { fontSize: 19, fontWeight: "700", color: colors.ink, fontVariant: ["tabular-nums"] },
  name: { fontSize: 15, fontWeight: "700", color: colors.ink },
  soft: { fontSize: 12, color: colors.inkSoft, lineHeight: 17 },
  owed: { fontSize: 17, fontWeight: "700", color: colors.ink, fontVariant: ["tabular-nums"] },
  track: { height: 6, backgroundColor: colors.hover, borderRadius: 3, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  note: { fontSize: 12, color: colors.ink, backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: 10, lineHeight: 17 },
  primary: { backgroundColor: colors.green, borderRadius: radius.md, minHeight: 44, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  button: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, minHeight: 44, paddingHorizontal: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  buttonText: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  links: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 4 },
  linkTap: { minHeight: 40, justifyContent: "center" },
  link: { color: colors.green, fontSize: 13, fontWeight: "600" },
  archived: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  error: { color: colors.red, fontSize: 14 },
});
