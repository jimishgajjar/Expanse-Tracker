import { useState } from "react";
import { Alert, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { format, parseISO } from "date-fns";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "@/components/text";
import { Button, Card, Empty, Loading, ScreenHeader, SectionTitle } from "@/components/ui";
import { apiBase, bindApi } from "@/lib/api";
import { refreshCards } from "@/lib/cards";
import { doubtAbout, entryTitle, KINDS, showInbox, useEmailInbox, type EmailInbox } from "@/lib/email-inbox";
import { useApp } from "@/lib/store";
import { colors, kit } from "@/lib/theme";

const failed = (e: unknown) => (e instanceof Error ? e.message : "Couldn't confirm that. Check your connection and try again.");

/** Bank emails to review, as on the website. Nothing is added until it is approved here. */
export default function CardEmails() {
  const api = bindApi();
  const router = useRouter();
  const { data, money, reload } = useApp();
  const q = useEmailInbox();
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const inbox = q.data;
  const [ticked, setTicked] = useState<string[]>([]);
  const ready = (inbox?.entries ?? []).filter((e) => e.ready).slice(0, 50);
  const chosen = ready.filter((e) => ticked.includes(e.id));
  const all = ready.length > 0 && chosen.length === ready.length;

  async function act(key: string, body: object, done: (r: EmailInbox) => string) {
    if (busy) return;
    setBusy(key);
    setNote(null);
    try { const r = await api<EmailInbox>("/email", { method: "POST", body }); showInbox(r); setNote({ text: done(r) }); }
    catch (e) { setNote({ text: failed(e), bad: true }); }
    finally { setBusy(""); }
  }
  const addChosen = () => void act("many", { action: "add-many", entries: chosen.map((e) => ({ id: e.id, category: e.category })) }, (r) => {
    setTicked([]);
    void Promise.all([reload(), refreshCards()]).catch(() => {});
    return `${r.added} added${r.left ? `. ${r.left} couldn't be added: review ${r.left === 1 ? "it" : "them"} one by one` : ""}`;
  });
  function disconnect(email: string) {
    const go = () => void act(email, { action: "disconnect", email }, () => "Gmail disconnected");
    const text = "Its emails still waiting here are removed. Entries you already added stay.";
    if (Platform.OS === "web") { if (window.confirm(`Disconnect ${email}? ${text}`)) go(); return; }
    Alert.alert(`Disconnect ${email}?`, text, [{ text: "Keep", style: "cancel" }, { text: "Disconnect", style: "destructive", onPress: go }]);
  }
  // Google's permission screen belongs to the website, where the person signs in and agrees.
  const connect = () => void Linking.openURL(new URL("/email-inbox", apiBase()).href).catch(() => setNote({ text: "Could not open your browser.", bad: true }));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Card emails" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.green} />}>
        {note ? <Text accessibilityRole="alert" style={{ fontSize: 15, lineHeight: 21, color: note.bad ? colors.red : colors.mintInk }}>{note.text}</Text> : null}
        {!inbox ? (q.error ? (
          <Card>
            <Text style={s.bad} accessibilityRole="alert">{failed(q.error)}</Text>
            <Button small kind="soft" title="Try again" onPress={() => void q.refetch()} style={{ marginTop: 12 }} />
          </Card>
        ) : <View style={{ paddingTop: 60 }}><Loading /></View>) : !inbox.connections.length ? (
          <Empty icon="mail" text={inbox.configured
            ? "Connect your Gmail on the website once, and your bank's emails wait here for you to approve. The tracker can only read, and nothing is added without you."
            : "Card emails aren't set up on this server yet."}
            action={inbox.configured ? <Button title="Connect on the website" icon="external-link" onPress={connect} /> : null} />
        ) : (
          <>
            <SectionTitle style={{ marginTop: 0 }}>{`Waiting for you${inbox.entries.length ? ` · ${inbox.entries.length}` : ""}`}</SectionTitle>
            {!inbox.entries.length ? (
              <Card><Text style={s.soft}>No bank emails are waiting. If your bank doesn&apos;t email you about purchases yet, turn on email alerts in your bank&apos;s app.</Text></Card>
            ) : (
              <>
              {ready.length > 1 ? (
                <Card style={{ gap: 12 }}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: all, disabled: !!busy }} disabled={!!busy}
                    onPress={() => setTicked(all ? [] : ready.map((e) => e.id))} style={s.all}>
                    <Tick on={all} />
                    <Text style={[s.title, { flex: 1 }]}>Select all {ready.length} that are ready</Text>
                  </Pressable>
                  <Text style={s.soft}>Ready means the shop, amount and account were read, and nothing like it is in your tracker yet. They are saved as shown here.</Text>
                  <Button title={chosen.length ? `Add ${chosen.length} selected` : "Add selected"} busy={busy === "many"} disabled={!!busy || !chosen.length} onPress={addChosen} />
                </Card>
              ) : null}
              <Card style={{ padding: 0 }}>
                {inbox.entries.map((e, i) => {
                  const category = data?.categories.find((c) => c.id === e.category);
                  const on = ticked.includes(e.id);
                  const account = data?.accounts.find((a) => a.id === e.accountId);
                  return (
                    <View key={e.id} style={[s.row, i > 0 && kit.divider]}>
                      <View style={{ flexDirection: "row", gap: 12 }}>
                        {ready.length > 1 && ready.includes(e) ? (
                          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !!busy }} accessibilityLabel={`Select ${entryTitle(e)}`} disabled={!!busy}
                            onPress={() => setTicked(on ? ticked.filter((id) => id !== e.id) : [...ticked, e.id])} style={s.tile}><Tick on={on} /></Pressable>
                        ) : <View style={s.tile}><Feather name={KINDS[e.kind].icon} size={18} color={colors.mintInk} /></View>}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.title} numberOfLines={2}>{entryTitle(e)}</Text>
                          <Text style={s.soft}>{format(parseISO(e.date), "d MMM yyyy")} · {account?.name ?? (e.last4 ? `Ending in ${e.last4}` : "Account not recognised")}</Text>
                          {inbox.connections.length > 1 ? <Text style={s.soft} numberOfLines={1}>From {e.mailbox}</Text> : null}
                          {e.kind === "purchase" ? <Text style={s.soft} numberOfLines={2}>{category ? `Suggested category: ${category.name}` : "No category yet"}</Text> : null}
                          {doubtAbout(e) ? <Text style={s.bad}>{doubtAbout(e)}</Text> : null}
                        </View>
                        <Text style={s.amount}>{e.amount === null ? "No amount" : money.money(e.amount)}</Text>
                      </View>
                      <View style={{ flexDirection: "row", gap: 8, marginLeft: 52 }}>
                        <Button small kind="soft" title="Review" disabled={!!busy} accessibilityLabel={`Review ${entryTitle(e)}`} onPress={() => router.push({ pathname: "/email-review", params: { id: e.id } })} />
                        <Button small kind="outline" title="Ignore" busy={busy === e.id} disabled={!!busy} accessibilityLabel={`Ignore ${entryTitle(e)}`}
                          onPress={() => void act(e.id, { action: "ignore", id: e.id }, () => "Email ignored")} />
                      </View>
                    </View>
                  );
                })}
              </Card>
              </>
            )}
            <SectionTitle>Connected Gmail</SectionTitle>
            <Card style={{ gap: 14 }}>
              {inbox.connections.map((c) => (
                <View key={c.email} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.title} numberOfLines={1}>{c.email}</Text>
                    <Text style={s.soft}>{c.syncedAt ? `Last checked ${format(parseISO(c.syncedAt), "d MMM, h:mm a")}` : "Not checked yet"}</Text>
                    {c.lastError ? <Text style={s.bad}>{c.lastError}</Text> : null}
                  </View>
                  <Button small kind="outline" title="Disconnect" busy={busy === c.email} disabled={!!busy} accessibilityLabel={`Disconnect ${c.email}`} onPress={() => disconnect(c.email)} />
                </View>
              ))}
              <Button title="Check now" icon="refresh-cw" busy={busy === "check"} disabled={!!busy}
                onPress={() => void act("check", { action: "check" }, (r) => (r.found ? `${r.found} new ${r.found === 1 ? "email" : "emails"} to review` : "No new bank emails"))} />
              <Button title="Connect another on the website" kind="outline" icon="external-link" onPress={connect} />
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Tick({ on }: { on: boolean }) {
  return <View style={[s.tick, on && s.ticked]}>{on ? <Feather name="check" size={16} color={colors.onAccent} /> : null}</View>;
}

const s = StyleSheet.create({
  row: { padding: 14, gap: 12 },
  tile: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenSoft },
  all: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  tick: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: colors.inkSoft, alignItems: "center", justifyContent: "center" },
  ticked: { backgroundColor: colors.green, borderColor: colors.green },
  title: { fontSize: 16, fontWeight: "500", color: colors.ink },
  soft: { fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  bad: { fontSize: 14, lineHeight: 20, color: colors.red },
  amount: { fontSize: 16, fontWeight: "600", color: colors.ink },
});
