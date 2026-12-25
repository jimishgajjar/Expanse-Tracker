import { Redirect, Tabs, useRouter } from "expo-router";
import type { BottomTabBarProps } from "expo-router/tabs";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { Loading } from "@/components/ui";
import { tapLight } from "@/lib/haptics";
import { useEmailCheckOnOpen } from "@/lib/email-inbox";
import { colors } from "@/lib/theme";

const ITEMS = [
  { name: "home", label: "Home", icon: "home" },
  { name: "activity", label: "Activity", icon: "list" },
  { name: "insights", label: "Insights", icon: "bar-chart-2" },
  { name: "more", label: "More", icon: "grid" },
] as const;

/** The website's bottom bar, the same on iPhone and Android: four places and one lime Add. */
function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const renderItem = (name: typeof ITEMS[number]["name"]) => {
    const route = state.routes.find((item) => item.name === name);
    if (!route) return null;
    const selected = state.routes[state.index]?.name === name;
    const item = ITEMS.find((entry) => entry.name === name)!;
    return (
      <Pressable
        key={name}
        onPress={() => {
          tapLight();
          const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!selected && !event.defaultPrevented) navigateToTab(route.key);
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={item.label}
        style={styles.item}
      >
        <View style={[styles.iconFrame, selected && styles.selectedFrame]}>
          <Feather name={item.icon} size={21} color={selected ? colors.mintInk : colors.inkSoft} />
        </View>
        <Text style={[styles.label, selected && styles.selectedLabel]}>{item.label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {renderItem("home")}
      {renderItem("activity")}
      <Pressable
        onPress={() => { tapLight(); router.push("/add"); }}
        accessibilityRole="button"
        accessibilityLabel="Add transaction"
        style={styles.addItem}
      >
        <View style={styles.addButton}><Feather name="plus" size={26} color={colors.limeInk} /></View>
        <Text style={styles.addLabel}>Add</Text>
      </Pressable>
      {renderItem("insights")}
      {renderItem("more")}
    </View>
  );
}

export default function TabsLayout() {
  const { ready, token, data } = useApp();
  const role = data?.workspaces.find((w) => w.id === data.activeWorkspaceId)?.role;
  useEmailCheckOnOpen(!!role && role !== "viewer");
  if (!ready) return <Loading />;
  if (!token) return <Redirect href="/login" />;

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="insights" />
      <Tabs.Screen name="more" />
      <Tabs.Screen name="capture" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row", alignItems: "flex-end", backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
    paddingTop: 8, paddingHorizontal: 8,
  },
  item: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "flex-end", gap: 3 },
  iconFrame: { width: 56, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  selectedFrame: { backgroundColor: colors.greenSoft },
  label: { color: colors.inkSoft, fontSize: 11, fontWeight: "500" },
  selectedLabel: { color: colors.ink, fontWeight: "600" },
  addItem: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "flex-end", gap: 3 },
  addButton: { width: 54, height: 54, borderRadius: 27, marginTop: -28, backgroundColor: colors.lime, borderWidth: 4, borderColor: colors.card, alignItems: "center", justifyContent: "center" },
  addLabel: { color: colors.ink, fontSize: 11, fontWeight: "600" },
});
