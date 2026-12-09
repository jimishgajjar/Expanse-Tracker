import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui";
import { tapLight } from "@/lib/haptics";
import { colors, radius } from "@/lib/theme";
import { currentDraftScope } from "@/lib/device-drafts";
import { apiBase } from "@/lib/api";

type Item = { label: string; icon: keyof typeof Feather.glyphMap; href: string; color: string };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Manage",
    items: [
      { label: "Credit cards", icon: "credit-card", href: "/cards", color: "#a51414" },
      { label: "Categories", icon: "tag", href: "/categories", color: "#2f6f9e" },
      { label: "Device drafts", icon: "edit-3", href: "/device-drafts", color: "#0d6e55" },
      { label: "Subscriptions & bills", icon: "repeat", href: "/subscriptions", color: "#6b5b95" },
      { label: "Savings goals", icon: "target", href: "/goals", color: "#0d6e55" },
    ],
  },
  {
    title: "Shared",
    items: [
      { label: "Split expenses", icon: "users", href: "/split", color: "#dd6b20" },
      { label: "Sharing", icon: "user-plus", href: "/members", color: "#d53f8c" },
    ],
  },
  {
    title: "App",
    items: [
      { label: "Add account", icon: "plus-square", href: "/account-form", color: "#6366f1" },
      { label: "Settings", icon: "settings", href: "/settings", color: "#787774" },
    ],
  },
];

export default function More() {
  const { data,signOut } = useApp();
  const user = useAuth((st) => st.user);
  const router = useRouter();
  const initial = (user?.name || user?.email || "?").slice(0, 1).toUpperCase();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        <Text style={s.bigTitle}>More</Text>

        <Card style={s.profile}>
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
        </Card>

        {GROUPS.map((g) => (
          <View key={g.title}>
            <Text style={s.section}>{g.title}</Text>
            <Card style={{ padding: 0, marginBottom: 18 }}>
              {g.items.filter(it=>it.href!=="/device-drafts" || currentDraftScope()).map((it, i) => (
                <Pressable
                  key={it.href + it.label}
                  onPress={() => {
                    tapLight();
                    router.push(it.href as never);
                  }}
                  style={({ pressed }) => [s.row, i > 0 && s.divider, pressed && { backgroundColor: colors.hover }]}
                >
                  <View style={[s.tile, { backgroundColor: it.color }]}>
                    <Feather name={it.icon} size={16} color="#fff" />
                  </View>
                  <Text style={s.rowText}>{it.label}</Text>
                  <Feather name="chevron-right" size={18} color={colors.inkFaint} />
                </Pressable>
              ))}
            </Card>
          </View>
        ))}

        <Text style={s.section}>Open on the website</Text>
        <Text style={{color:colors.inkSoft,marginBottom:8}}>Confirm your tracker in the browser before making changes.</Text>
        <Card style={{padding:0,marginBottom:18}}>
          {[{name:"Planning & forecasts",path:"/?tab=planning"},...(data?.finance?[{name:"Debt & currencies",path:"/financial-position"}]:[])].map(item=>
            <Pressable key={item.path} accessibilityRole="link" style={s.row} onPress={()=>{
              const url=new URL(item.path,apiBase());
              if(url.protocol!=="https:" && !["localhost","127.0.0.1","10.0.2.2"].includes(url.hostname)) return Alert.alert("Open the secure tracker website to continue.");
              void Linking.openURL(url.href).catch(()=>Alert.alert("Could not open your browser."));
            }}><Text style={s.rowText}>{item.name}</Text><Feather name="external-link" size={16} color={colors.inkSoft}/></Pressable>)}
        </Card>
        <Pressable onPress={signOut} style={s.signOut}>
          <Feather name="log-out" size={16} color={colors.red} />
          <Text style={s.signOutText}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  bigTitle: { fontSize: 24, color: colors.ink, letterSpacing: -0.5, marginBottom: 12, fontFamily: "SourceSerif4_600SemiBold" },
  profile: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.green, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontSize: 17, fontWeight: "800" },
  name: { fontSize: 15, fontWeight: "700", color: colors.ink },
  email: { fontSize: 12, color: colors.inkSoft, marginTop: 1 },
  section: { fontSize: 14, fontWeight: "600", color: colors.ink, marginBottom: 8, marginLeft: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingVertical: 8, paddingHorizontal: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  tile: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, fontSize: 13, fontWeight: "600", color: colors.ink },
  signOut: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, marginTop: 4 },
  signOutText: { color: colors.red, fontSize: 15, fontWeight: "600" },
});
