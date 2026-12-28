import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { bindApi } from "@/lib/api";
import { qk } from "@/lib/query";
import { Button, Card, IconBubble, Loading, ScreenHeader, SectionTitle, Segmented } from "@/components/ui";
import { colors, kit } from "@/lib/theme";
import type { Member } from "@/lib/types";

export default function Members() {
  const api = bindApi();
  const me = useAuth((s) => s.user);
  const q = useQuery({ queryKey: qk.members(), queryFn: () => api<{ members: Member[]; invites: string[] }>("/members") });
  const members = q.data?.members ?? [];
  const invites = q.data?.invites ?? [];

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "viewer">("member");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function invite() {
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    setSent(null);
    try {
      const res = await api<{ emailed?: boolean }>("/members", { method: "POST", body: { email: email.trim(), role } });
      setSent(res.emailed ? "Invitation emailed." : "Invitation saved, but no email went out. Tell them to sign in or sign up with this address.");
      setEmail("");
      await q.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't invite.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    await api(`/members/${id}`, { method: "DELETE" });
    await q.refetch();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Sharing" />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => void q.refetch()} tintColor={colors.green} />}
      >
        <SectionTitle style={{ marginTop: 8 }}>Invite someone</SectionTitle>
        <Card style={{ gap: 14 }}>
          <Text style={{color:colors.inkSoft,fontSize:14,lineHeight:20}}>We email them a link. Someone new can sign up with the invited email to join.</Text>
          <TextInput
            style={s.input}
            accessibilityLabel="Email address to invite"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            inputMode="email"
            placeholder="their@email.com"
            placeholderTextColor={colors.inkFaint}
          />
          <Segmented options={[{ value: "member", label: "Can edit" }, { value: "viewer", label: "View only" }]} value={role} onChange={setRole} />
          {error ? <Text style={s.error}>{error}</Text> : null}
          {sent ? <Text accessibilityLiveRegion="polite" style={s.sub}>{sent}</Text> : null}
          <Button title="Invite" onPress={invite} busy={busy} />
        </Card>

        <SectionTitle>People · {members.length}</SectionTitle>
        <Card style={{ padding: 0 }}>
          {q.isLoading ? (
            <View style={{ padding: 24 }}>
              <Loading />
            </View>
          ) : (
            members.map((m, i) => (
              <View key={m.id} style={[s.row, i > 0 && kit.divider]}>
                <IconBubble label={m.name || m.email} color={colors.blue} size={42} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.name} numberOfLines={1}>
                    {m.name || m.email}
                    {m.id === me?.id ? " (you)" : ""}
                  </Text>
                  <Text style={s.sub} numberOfLines={1}>
                    {m.email} · {m.role}
                  </Text>
                </View>
                {m.id !== me?.id && m.role !== "owner" ? (
                  <Pressable onPress={() => remove(m.id)} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Remove ${m.name || m.email}`}>
                    <Feather name="x" size={18} color={colors.inkFaint} />
                  </Pressable>
                ) : null}
              </View>
            ))
          )}
        </Card>

        {invites.length > 0 ? (
          <>
            <SectionTitle>Pending invites</SectionTitle>
            <Card style={{ padding: 0 }}>
              {invites.map((e, i) => (
                <View key={e} style={[s.row, i > 0 && kit.divider]}>
                  <Feather name="clock" size={16} color={colors.inkFaint} style={{ marginLeft: 4 }} />
                  <Text style={s.sub}>{e}</Text>
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  input: kit.input,
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10, paddingHorizontal: 16 },
  name: { fontSize: 16, fontWeight: "600", color: colors.ink },
  sub: { fontSize: 14, color: colors.inkSoft, marginTop: 2 },
  error: { color: colors.red, fontSize: 14 },
});
