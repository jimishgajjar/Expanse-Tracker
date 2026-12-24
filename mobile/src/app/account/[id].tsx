import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { DeepPanel, IconButton, Loading, ScreenHeader, SectionTitle } from "@/components/ui";
import { LucideIcon } from "@/lib/icons";
import { EntryFilters, LedgerList, SearchField } from "@/components/ledger-list";
import { activityGroups, type EntryFilter } from "@/lib/activity-list";
import { colors, fonts } from "@/lib/theme";

export default function AccountDetail() {
  const api = bindApi();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, money, reload } = useApp();
  const router = useRouter();
  const [search, setSearch] = useState("");

  const account = data?.accounts.find((a) => a.id === id);
  const [filter,setFilter]=useState<EntryFilter>("all");
  const groups=useMemo(()=>activityGroups(data?.transactions??[],data?.transfers??[],data?.accounts??[],filter,search,id),[data,id,filter,search]);

  if (!data) return <Loading />;
  if (!account) {
    return (
      <SafeAreaView style={s.missing}>
        <Text style={{ color: colors.inkSoft }}>Account not found.</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: colors.green, marginTop: 8 }}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const acc = account;
  async function toggleArchive() {
    await api(`/accounts/${acc.id}/archive`, { method: "POST", body: { archived: !acc.archived } });
    await reload();
  }
  async function removeAccount() {
    await api(`/accounts/${acc.id}`, { method: "DELETE" });
    await reload();
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title={account.name} right={<>
        <IconButton icon="edit-2" label="Edit account" onPress={() => router.push(acc.type === "card" ? `/card-form?id=${acc.id}` : `/account-form?id=${acc.id}`)} />
        <IconButton icon={acc.archived ? "rotate-ccw" : "archive"} label={acc.archived ? "Restore account" : "Archive account"} onPress={toggleArchive} />
        <IconButton icon="trash-2" label="Delete account" color={colors.red} onPress={removeAccount} />
      </>} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <DeepPanel style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={s.icon}><LucideIcon name={account.icon} size={22} color="#ffffff" /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.soft}>{data.finance?.report ? "Original tracker balance · "+data.settings.currencyCode : "Balance"}</Text>
              <Text style={[s.soft, { textTransform: "capitalize" }]}>{account.type}</Text>
            </View>
          </View>
          <Text style={s.balance} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{money.balance(account.balance)}</Text>
          <View style={s.stats}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.soft}>In · all time</Text>
              <Text style={s.stat} numberOfLines={1} adjustsFontSizeToFit>{money.money(account.income)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.soft}>Out · all time</Text>
              <Text style={s.stat} numberOfLines={1} adjustsFontSizeToFit>{money.money(account.expense)}</Text>
            </View>
          </View>
        </DeepPanel>

        <SectionTitle style={{ marginTop: 16 }}>Activity · selected period</SectionTitle>
        <EntryFilters value={filter} onChange={setFilter}/>
        <View style={{ marginBottom: 16 }}><SearchField value={search} onChange={setSearch} /></View>
        <LedgerList groups={groups} money={money} account={id}/>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  missing: { flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  soft: { fontSize: 14, color: colors.deepInk, opacity: 0.85 },
  balance: { fontFamily: fonts.display, fontSize: 42, letterSpacing: -1.6, color: "#ffffff", marginTop: 14, fontVariant: ["tabular-nums"] },
  stats: { flexDirection: "row", gap: 16, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: "rgba(233,243,238,0.18)" },
  stat: { fontSize: 17, fontWeight: "600", color: "#ffffff", marginTop: 2, fontVariant: ["tabular-nums"] },
});
