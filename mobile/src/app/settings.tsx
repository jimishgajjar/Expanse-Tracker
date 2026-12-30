import { useState } from "react";
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DeliveryChannel, NotificationOptions, NotificationTopic } from "../../../src/lib/notification-options";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { bindApi } from "@/lib/api";
import type { Workspace } from "@/lib/types";
import { registerForPush } from "@/lib/push";
import { Button, Card, Loading, ScreenHeader, SectionTitle } from "@/components/ui";
import { RegionSettings } from "@/components/region-settings";
import { colors, kit } from "@/lib/theme";


export default function Settings() {
  const api = bindApi();
  const { data, loading, reload, signOut } = useApp();
  const user = useAuth((st) => st.user);
  const switchTracker = useAuth((st) => st.switchTracker);
  const phoneLock=useAuth(st=>st.phoneLock);
  const configureLock=useAuth(st=>st.configureLock);
  const [lockMessage,setLockMessage]=useState("");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notif, setNotif] = useState<string | null>(null);

  if (!data) return <Loading />;
  async function switchTo(workspaceId: string) {
    if (busy || workspaceId === data?.activeWorkspaceId) return;
    setBusy(true);
    try {
      await switchTracker(workspaceId);
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
    }
  }
  async function enableNotifications() {
    setNotif("Requesting…");
    const t = await registerForPush();
    setNotif(t ? "Enabled on this device." : "Push is unavailable. Check notification permission in phone settings, then retry from an installed build.");
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Settings" />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.green} />}
      >
        {Platform.OS!=="web" && <Card style={{gap:12,marginBottom:4}}>
          <Text style={kit.section}>Privacy on this phone</Text>
          <Text style={s.cardLabel}>Lock on return with your face, fingerprint, or device passcode. Enable this to open device drafts while offline.</Text>
          <Button title={phoneLock?"Turn off phone lock":"Enable phone lock"} kind="soft" icon={phoneLock?"unlock":"lock"} disabled={busy} onPress={()=>{
            setBusy(true);setLockMessage("");void configureLock(!phoneLock).catch(e=>setLockMessage(e.message)).finally(()=>setBusy(false));
          }}/>
          {lockMessage ? <Text accessibilityRole="alert">{lockMessage}</Text>:null}
        </Card>}
        <SectionTitle>Account</SectionTitle>
        <Card>
          <Text style={s.cardLabel}>Email</Text>
          <Text style={s.cardValue}>{user?.email ?? "—"}</Text>
        </Card>

        <SectionTitle>Your trackers</SectionTitle>
        <Trackers list={data.workspaces} active={data.activeWorkspaceId} me={user?.id} busy={busy} onOpen={switchTo} onRenamed={reload} />

        <SectionTitle>Country, currency and time zone</SectionTitle>
        <RegionSettings key={data.activeWorkspaceId ?? "none"} />

        <SectionTitle>Security</SectionTitle>
        <Card style={{ padding: 0 }}>
          <Pressable onPress={() => router.push("/change-password")} style={s.row}>
            <Feather name="lock" size={16} color={colors.ink} style={{ width: 24 }} />
            <Text style={s.rowText}>Change password</Text>
            <Feather name="chevron-right" size={18} color={colors.inkFaint} />
          </Pressable>
        </Card>

        <SectionTitle>Reminders and digests</SectionTitle>
        <Card>
          {data.activeWorkspaceId ?
            <NotificationChoices key={data.activeWorkspaceId} workspace={data.activeWorkspaceId} /> :
            <Text style={s.cardLabel}>Open a household tracker to choose your reminders and digests.</Text>}
          <Button small kind="soft" icon="bell" title="Enable push on this device" onPress={enableNotifications} />
          {notif ? <Text style={{ color: colors.inkSoft, fontSize: 13, marginTop: 8 }}>{notif}</Text> : null}
        </Card>

        <Button title="Sign out" kind="danger" icon="log-out" onPress={() => void signOut()} style={{ marginTop: 28 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** Tap a tracker to open it. The pencil renames the ones this person owns, open or not. */
function Trackers({ list, active, me, busy, onOpen, onRenamed }: {
  list: Workspace[]; active: string | null; me?: string; busy: boolean; onOpen: (id: string) => void; onRenamed: () => unknown;
}) {
  const api = bindApi();
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function save(w: Workspace) {
    if (saving || !name.trim()) return;
    if (name.trim() === w.name) return setEditing(null);
    setSaving(true);
    setError("");
    try {
      await api("/workspace", { method: "PATCH", body: { workspace: w.id, name } });
      setEditing(null);
      await onRenamed();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }
  return <Card style={{ padding: 0 }}>
    {list.map((w, i) => editing === w.id ? (
      <View key={w.id} style={[{ padding: 16, gap: 12 }, i > 0 && kit.divider]}>
        <TextInput accessibilityLabel={`New name for ${w.name}`} value={name} onChangeText={setName} autoFocus maxLength={80} style={kit.input}
          returnKeyType="done" onSubmitEditing={() => void save(w)} />
        {error ? <Text accessibilityRole="alert" style={{ color: colors.red, fontSize: 14 }}>{error}</Text> : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button title="Save name" busy={saving} disabled={!name.trim()} onPress={() => void save(w)} style={{ flex: 1 }} />
          <Button title="Cancel" kind="outline" disabled={saving} onPress={() => setEditing(null)} style={{ flex: 1 }} />
        </View>
      </View>
    ) : (
      <View key={w.id} style={[s.row, i > 0 && kit.divider]}>
        <Pressable accessibilityRole="button" accessibilityLabel={w.id === active ? `${w.name}, open now` : `Open ${w.name}`} disabled={busy} onPress={() => onOpen(w.id)}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
          <View style={{ flex: 1 }}>
            <Text style={[s.rowText, { flex: 0 }]} numberOfLines={1}>{w.name}</Text>
            <Text style={s.cardLabel}>{w.id.startsWith("personal:") ? "Private, only you see it" : w.ownerId === me ? "You own this" : "Shared with you"}</Text>
          </View>
          {w.id === active ? <Feather name="check" size={18} color={colors.green} /> : null}
        </Pressable>
        {w.ownerId === me ? <Pressable accessibilityRole="button" accessibilityLabel={`Rename ${w.name}`} hitSlop={8} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
          onPress={() => { setName(w.name); setError(""); setEditing(w.id); }}><Feather name="edit-2" size={18} color={colors.inkSoft} /></Pressable> : null}
      </View>
    ))}
  </Card>;
}

function NotificationChoices({workspace}: {workspace:string}) {
  const api = bindApi();
  const view = useAuth(state => state.viewKey);
  const cache = useQueryClient();
  const key = ["notification-choices",view,workspace] as const;
  const path = "/notification-preferences?workspace=" + encodeURIComponent(workspace);
  const options = useQuery({queryKey:key, queryFn:() => api<NotificationOptions>(path), enabled:!!view});
  const save = useMutation({
    mutationFn:(change:{topic:NotificationTopic; channel:DeliveryChannel; enabled:boolean}) => api<NotificationOptions>(path,{method:"PATCH",body:change}),
    onSuccess:result => { if (view === useAuth.getState().viewKey) cache.setQueryData(key,result); },
    onError:() => { if (view === useAuth.getState().viewKey) void cache.invalidateQueries({queryKey:key}); },
  });
  if (options.isError) return <Pressable accessibilityRole="button" onPress={() => void options.refetch()}>
    <Text style={s.rowText}>Couldn’t load your choices. Tap to retry.</Text></Pressable>;
  if (!options.data) return <Text style={s.cardLabel}>Loading your choices…</Text>;
  return <View style={{gap:8, marginBottom:14}}>
    <Text style={s.cardLabel}>Invitation choices apply across your account. Other choices apply only to this household, including comments that mention you.</Text>
    {options.data.choices.map(row => <View key={row.topic} style={[kit.divider,{paddingTop:12,gap:8}]}>
      <Text style={s.rowText}>{row.label}</Text>
      <View style={{flexDirection:"row",gap:24,flexWrap:"wrap"}}>{(["email","push"] as const).map(channel =>
        <View key={channel} style={{flexDirection:"row",gap:8,alignItems:"center"}}>
          <Text style={s.cardLabel}>{channel === "email" ? "Email" : "Push"}</Text>
          <Switch trackColor={{true:colors.flowIn,false:colors.borderStrong}} thumbColor="#ffffff" accessibilityLabel={row.label+" by "+channel} value={row[channel]}
            disabled={save.isPending || (channel === "email" && !options.data.emailVerified && !row.email)}
            onValueChange={enabled => save.mutate({topic:row.topic,channel,enabled})} />
        </View>)}</View>
    </View>)}
    {!options.data.emailVerified && <Text style={s.cardLabel}>Verify your email address to receive email updates.</Text>}
    {options.data.preview && <Text style={s.cardLabel}>This preview saves choices without sending messages.</Text>}
    {save.isError && <Text accessibilityRole="alert" style={s.cardLabel}>Couldn’t confirm the change. Check your choices and try again.</Text>}
  </View>;
}

const s = StyleSheet.create({
  cardLabel: { fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  cardValue: { fontSize: 16, fontWeight: "600", color: colors.ink, marginTop: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 16 },
  rowText: { flex: 1, fontSize: 16, fontWeight: "500", color: colors.ink },
});
