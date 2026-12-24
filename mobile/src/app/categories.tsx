import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useApp } from "@/lib/store";
import { Card, IconBubble, IconButton, Loading, ScreenHeader, SectionTitle } from "@/components/ui";
import { colors, kit } from "@/lib/theme";

export default function Categories() {
  const { data, loading, reload } = useApp();
  const router = useRouter();
  if (!data) return <Loading />;

  const groups = [
    { title: "Expense", items: data.categories.filter((c) => c.kind === "expense") },
    { title: "Income", items: data.categories.filter((c) => c.kind === "income") },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Categories" right={<IconButton icon="plus" label="Add a category" color={colors.green} onPress={() => router.push("/category-form")} />} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.green} />}
      >
        {groups.map((g, gi) => (
          <View key={g.title}>
            <SectionTitle style={{ marginTop: gi ? 28 : 8 }}>{g.title}</SectionTitle>
            <Card style={{ padding: 0 }}>
              {g.items.length === 0 ? (
                <Text style={s.empty}>None yet.</Text>
              ) : (
                g.items.map((c, i) => (
                  <Pressable key={c.id} onPress={() => router.push(`/category-form?id=${c.id}`)} style={[s.row, i > 0 && kit.divider]}>
                    <IconBubble icon={c.icon} color={c.color} size={40} />
                    <Text style={s.rowText} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Feather name="chevron-right" size={18} color={colors.inkFaint} />
                  </Pressable>
                ))
              )}
            </Card>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60, paddingVertical: 9, paddingHorizontal: 14 },
  rowText: { flex: 1, fontSize: 16, fontWeight: "500", color: colors.ink },
  empty: { color: colors.inkSoft, fontSize: 15, padding: 18 },
});
