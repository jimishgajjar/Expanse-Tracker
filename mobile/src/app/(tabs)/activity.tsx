import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { Loading } from "@/components/ui";
import { colors, kit } from "@/lib/theme";
import { activityGroups, type EntryFilter } from "@/lib/activity-list";
import { EntryFilters, LedgerList, SearchField } from "@/components/ledger-list";
import { FinancialPosition } from "@/components/financial-position";



export default function Activity() {
  const { data, loading, reload, money } = useApp();
  const [filter, setFilter] = useState<EntryFilter>("all");
  const [original,setOriginal]=useState(false);
  const [search, setSearch] = useState("");

  const groups = useMemo(()=>activityGroups(data?.transactions??[],data?.transfers??[],data?.accounts??[],filter,search),[data,filter,search]);

  if (!data) return <Loading />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={s.head}>
        <Text style={[kit.pageTitle, { marginBottom: 14 }]} accessibilityRole="header">Activity</Text>
        <EntryFilters value={filter} onChange={setFilter}/>
        <SearchField value={search} onChange={setSearch} />
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.green} />}
      >
        {data.finance?.report && <FinancialPosition finance={data.finance} original={original} toggle={()=>setOriginal(!original)}/>}
        {(!data.finance?.report || original) && <LedgerList groups={groups} money={money}/>}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingTop: 12, gap: 2 },
});
