import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { useEmailInbox } from "@/lib/email-inbox";
import { Button, Card, DeepPanel, Pill, SectionTitle } from "@/components/ui";
import { tapLight } from "@/lib/haptics";
import { colors, kit } from "@/lib/theme";
import { currentDraftScope } from "@/lib/device-drafts";
import { apiBase } from "@/lib/api";

type Item = { label: string; icon: keyof typeof Feather.glyphMap; href: string };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Manage",
    items: [
      { label: "Planning", icon: "trending-up", href: "/planning" },
      { label: "Credit cards", icon: "credit-card", href: "/cards" },
      { label: "Card emails", icon: "mail", href: "/card-emails" },
      { label: "Categories", icon: "tag", href: "/categories" },
      { label: "Device drafts", icon: "edit-3", href: "/device-drafts" },
      { label: "Subscriptions & bills", icon: "repeat", href: "/subscriptions" },
      { label: "Savings goals", icon: "target", href: "/goals" },
    ],
  },
  {
    title: "Shared",
    items: [
      { label: "Split expenses", icon: "users", href: "/split" },
      { label: "Sharing", icon: "user-plus", href: "/members" },
    ],
  },
  {
    title: "App",
    items: [
      { label: "Add account", icon: "plus-square", href: "/account-form" },
      { label: "Settings", icon: "settings", href: "/settings" },
    ],
  },
];

export default function More() {
  const { data,signOut } = useApp();
  const user = useAuth((st) => st.user);
  const router = useRouter();
  const canEdit = data?.workspaces.find((w) => w.id === data.activeWorkspaceId)?.role !== "viewer";
  const waiting = useEmailInbox(canEdit).data?.entries.length ?? 0;
  const initial = (user?.name || user?.email || "?").slice(0, 1).toUpperCase();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        <Text style={[kit.pageTitle, { marginBottom: 14 }]} accessibilityRole="header">More</Text>

        <DeepPanel style={s.profile}>
          <View style={s.avatar}>
            <Text style={s.avatarText}>{initial}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.name} numberOfLines={1}>
              {user?.name || "Your account"}
            </Text>
            <Text style={s.email} numberOfLines={1}>
              {user?.email}
            </Text>
          </View>
        </DeepPanel>

        {GROUPS.map((g) => (
          <View key={g.title}>
            <SectionTitle>{g.title}</SectionTitle>
            <Card style={{ padding: 0}}>
              {g.items.filter(it=>(it.href!=="/device-drafts" || currentDraftScope()) && (it.href!=="/card-emails" || canEdit)).map((it, i) => (
                <Pressable
                  key={it.href + it.label}
                  onPress={() => {
                    tapLight();
                    router.push(it.href as never);
                  }}
                  style={({ pressed }) => [s.row, i > 0 && kit.divider, pressed && { backgroundColor: colors.hover }]}
                >
                  <View style={s.tile}>
                    <Feather name={it.icon} size={19} color={colors.mintInk} />
                  </View>
                  <Text style={s.rowText}>{it.label}</Text>
                  {it.href==="/card-emails" && waiting ? <Pill label={`${waiting} to review`} color={colors.green} /> : null}
                  <Feather name="chevron-right" size={18} color={colors.inkFaint} />
                </Pressable>
              ))}
            </Card>
          </View>
        ))}

        <SectionTitle style={{ marginBottom: 4 }}>Open on the website</SectionTitle>
        <Text style={{color:colors.inkSoft,fontSize:14,lineHeight:20,marginBottom:12}}>Confirm your tracker in the browser before making changes.</Text>
        <Card style={{padding:0}}>
          {[{name:"What-if and more planning tools",path:"/?tab=planning"},...(data?.finance?[{name:"Debt & currencies",path:"/financial-position"}]:[])].map((item,i)=>
            <Pressable key={item.path} accessibilityRole="link" style={[s.row, i > 0 && kit.divider]} onPress={()=>{
              const url=new URL(item.path,apiBase());
              if(url.protocol!=="https:" && !["localhost","127.0.0.1","10.0.2.2"].includes(url.hostname)) return Alert.alert("Open the secure tracker website to continue.");
              void Linking.openURL(url.href).catch(()=>Alert.alert("Could not open your browser."));
            }}><Text style={s.rowText}>{item.name}</Text><Feather name="external-link" size={16} color={colors.inkSoft}/></Pressable>)}
        </Card>
        <Button title="Sign out" kind="danger" icon="log-out" onPress={() => void signOut()} style={{ marginTop: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  profile: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.deepInk, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#0c4634", fontSize: 21, fontWeight: "600" },
  name: { fontSize: 18, fontWeight: "600", color: "#ffffff" },
  email: { fontSize: 14, color: colors.deepInk, opacity: 0.85, marginTop: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60, paddingVertical: 9, paddingHorizontal: 14 },
  tile: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenSoft },
  rowText: { flex: 1, fontSize: 16, fontWeight: "500", color: colors.ink },
});
