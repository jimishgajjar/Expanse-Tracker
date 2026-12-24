import { useState } from "react";
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, View } from "react-native";
import { Text } from "@/components/text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DeliveryChannel, NotificationOptions, NotificationTopic } from "../../../src/lib/notification-options";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { bindApi } from "@/lib/api";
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

        {data.workspaces.length > 1 ? (
          <>
            <SectionTitle>Trackers</SectionTitle>
            <Card style={{ padding: 0 }}>
              {data.workspaces.map((w, i) => (
                <Pressable key={w.id} onPress={() => switchTo(w.id)} style={[s.row, i > 0 && kit.divider]}>
                  <Text style={s.rowText} numberOfLines={1}>
                    {w.name}
                  </Text>
                  {w.id === data.activeWorkspaceId ? <Feather name="check" size={18} color={colors.green} /> : null}
                </Pressable>
              ))}
            </Card>
          </>
        ) : null}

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
