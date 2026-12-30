import { useState } from "react";
import { Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { dueLine, owedWord, refreshCards, shortDay, useCards } from "@/lib/cards";
import { Button, Card as Panel, DeepPanel, Empty, IconButton, Loading, Progress, ScreenHeader, SectionTitle } from "@/components/ui";
import { CardThumb } from "@/components/card-face";
import { colors, kit } from "@/lib/theme";
import type { Card } from "@/lib/types";

/** Every credit card: what is owed, when it is due, and paying it. */
export default function Cards() {
  const api = bindApi();
  const { data, money, reload } = useApp();
  const router = useRouter();
  const { card: asked } = useLocalSearchParams<{ card?: string }>();
  const q = useCards();
  const [error, setError] = useState<string | null>(null);
  // One card at a time shows its less used actions.
  const [more, setMore] = useState<string | null>(null);
  // What needs paying first is first; the rest keep their own order.
  const dueKey = (c: Card) => ((c.status.remaining ?? 0) > 0 && c.status.due) || "9999";
  const cards = [...(q.data?.cards ?? [])].sort((a, b) => dueKey(a).localeCompare(dueKey(b)));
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

  const details = (c: Card) => {
    const st = c.status;
    if (st.minimum === null && st.interest === null && !st.cashback && st.difference !== 0) return null;
    return (
      <View style={{ gap: 6 }}>
        {st.minimum !== null ? <Text style={s.soft}>Minimum payment {money.money(st.minimum)}. Paying only this leaves the rest to build interest.</Text> : null}
        {st.interest !== null ? <Text style={s.soft}>Not paying the full amount by the due date costs about {money.money(st.interest)} a month in interest at {c.apr}%.</Text> : null}
        {st.cashback ? <Text style={s.soft}>About {money.money(st.cashback)} cashback on purchases since the last statement.</Text> : null}
        {st.difference === 0 ? <Text style={[s.soft, { color: colors.green }]}>Matches your {shortDay(st.close!)} bill.</Text> : null}
      </View>
    );
  };
  const rows = (c: Card): [title: string, onPress: () => void, danger?: boolean][] => [
    // Whichever of these two already has a button is left out.
    ...(c.status.remaining === null ? [["Add a purchase", () => router.push(`/add?account=${c.id}`)] as [string, () => void]] : []),
    ...(c.status.close && c.status.remaining !== null ? [["Enter bill", () => router.push(`/card-bill?id=${c.id}`)] as [string, () => void]] : []),
    ["See activity", () => router.push(`/account/${c.id}`)],
    ["Edit card", () => router.push(`/card-form?id=${c.id}`)],
    ["Archive card", () => void archive(c.id, true)],
    ["Delete card", () => remove(c), true],
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Credit cards" right={canEdit ? <IconButton icon="plus" label="Add a card" color={colors.green} onPress={() => router.push("/card-form")} /> : undefined} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => void q.refetch()} tintColor={colors.green} />}>
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        {q.isLoading ? <View style={{ paddingTop: 60 }}><Loading /></View>
          : q.error && !q.data ? (
            <Panel>
              <Text style={s.error} accessibilityRole="alert">{q.error instanceof Error ? q.error.message : "Couldn't load your cards."}</Text>
              <Button small kind="soft" title="Try again" onPress={() => void q.refetch()} style={{ marginTop: 12 }} />
            </Panel>
          ) : cards.length === 0 ? (
            <Empty icon="credit-card" text={canEdit ? "Add each card you use and what you owe on it now. Purchases then count on the day you make them, and paying the bill is never counted as spending twice." : "Someone who can edit this tracker can add cards here."}
              action={canEdit ? <Button title="Add a card" onPress={() => router.push("/card-form")} /> : null} />
          ) : (
            <>
              <DeepPanel style={{ flexDirection: "row", gap: 16 }}>
                <View style={s.cell}>
                  <Text style={s.deepSoft}>Owed on all cards</Text>
                  <Text style={s.figure} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{money.money(owed)}</Text>
                </View>
                <View style={[s.cell, s.cellRule]}>
                  <Text style={s.deepSoft}>Next payment</Text>
                  <Text style={s.figure} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{next ? money.money(next.status.remaining!) : "None due"}</Text>
                  {next ? <Text style={s.deepSoft} numberOfLines={2}>{next.name}, {next.status.overdue ? "was due" : "due"} {shortDay(next.status.due!)}</Text> : null}
                </View>
              </DeepPanel>
              {cards.map((c) => {
                const st = c.status;
                return (
                  <Panel key={c.id} style={[{ gap: 14 }, asked === c.id ? { borderColor: colors.green } : {}]}>
                    {/* Tapping the card opens its purchases and payments, like tapping an account. */}
                    <Pressable onPress={() => router.push(`/account/${c.id}`)} accessibilityRole="link" accessibilityLabel={`${c.name}, ${money.money(c.owed)} ${owedWord(c.owed)}. ${dueLine(c, money.money)}. See activity`} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                      <CardThumb last4={c.last4} look={c.look} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.name}>{c.name}</Text>
                        <Text style={[s.soft, st.overdue && { color: colors.red, fontWeight: "600" }]}>{dueLine(c, money.money)}</Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={s.owed}>{money.money(c.owed)}</Text>
                        <Text style={s.soft}>{owedWord(c.owed)}</Text>
                      </View>
                    </Pressable>
                    {st.used !== null ? (
                      <View>
                        <Progress percent={st.used} color={st.used >= 80 ? colors.red : colors.green} label={`${c.name} limit used`} />
                        <Text style={[s.soft, { marginTop: 8 }]}>{st.used}% used, {money.money(Math.max(0, st.available!))} left</Text>
                      </View>
                    ) : null}
                    {st.difference !== null && st.difference !== 0 ? (
                      <Text style={s.note}>
                        Your {shortDay(st.close!)} bill is {money.money(st.difference)} {st.difference > 0 ? "more" : "less"} than what is recorded here.{" "}
                        {st.difference > 0 ? "Some purchases, interest or fees may be missing." : "A purchase may be recorded twice, or a payment or refund is missing."}
                      </Text>
                    ) : null}
                    {!canEdit || more === c.id ? details(c) : null}
                    {canEdit ? (
                      <>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                          <Button small kind={(st.remaining ?? 0) > 0 ? undefined : "soft"} title="Pay card" onPress={() => router.push(`/card-pay?id=${c.id}`)} accessibilityLabel={`Pay ${c.name}`} style={{ flexGrow: 1, flexBasis: 98 }} />
                          {st.remaining === null
                            ? <Button small kind="soft" title={st.close ? "Enter bill" : "Add bill dates"} onPress={() => router.push(st.close ? `/card-bill?id=${c.id}` : `/card-form?id=${c.id}`)} accessibilityLabel={`${st.close ? "Enter the bill" : "Add bill dates"} for ${c.name}`} style={{ flexGrow: 1, flexBasis: 98 }} />
                            : <Button small kind="soft" title="Purchase" onPress={() => router.push(`/add?account=${c.id}`)} accessibilityLabel={`Add a purchase on ${c.name}`} style={{ flexGrow: 1, flexBasis: 98 }} />}
                          <Button small kind="soft" title={more === c.id ? "Less" : "More"} onPress={() => setMore(more === c.id ? null : c.id)} accessibilityLabel={`${more === c.id ? "Fewer" : "More"} actions for ${c.name}`} />
                        </View>
                        {more === c.id ? (
                          <View>
                            {rows(c).map(([title, onPress, danger], i) => (
                              <Pressable key={title} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}, ${c.name}`} style={[s.option, i > 0 && kit.divider]}>
                                <Text style={[s.optionText, danger && { color: colors.red }]}>{title}</Text>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                      </>
                    ) : null}
                  </Panel>
                );
              })}
            </>
          )}
        {archived.length > 0 ? (
          <>
            <SectionTitle style={{ marginBottom: 0 }}>Archived cards</SectionTitle>
            <Panel style={{ padding: 0 }}>
              {archived.map((a, i) => (
                <View key={a.id} style={[s.archived, i > 0 && kit.divider]}>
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
  deepSoft: { fontSize: 13, color: colors.deepInk, opacity: 0.85 },
  cellRule: { borderLeftWidth: 1, borderLeftColor: "rgba(233,243,238,0.18)", paddingLeft: 16 },
  cell: { flex: 1, minWidth: 0, gap: 3 },
  figure: { fontSize: 20, fontWeight: "600", letterSpacing: -0.5, color: "#ffffff", fontVariant: ["tabular-nums"] },
  name: { fontSize: 17, fontWeight: "600", letterSpacing: -0.2, color: colors.ink },
  soft: { fontSize: 14, color: colors.inkSoft, lineHeight: 20 },
  owed: { fontSize: 20, fontWeight: "600", letterSpacing: -0.4, color: colors.ink, fontVariant: ["tabular-nums"] },
  note: { fontSize: 14, color: colors.ink, backgroundColor: colors.cardAlt, borderRadius: 14, padding: 12, lineHeight: 20 },
  option: { minHeight: 48, justifyContent: "center" },
  optionText: { fontSize: 16, fontWeight: "500", color: colors.ink },
  linkTap: { minHeight: 40, justifyContent: "center" },
  link: { color: colors.green, fontSize: 14, fontWeight: "600" },
  archived: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  error: { color: colors.red, fontSize: 14 },
});
