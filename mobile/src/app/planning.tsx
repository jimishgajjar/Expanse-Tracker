import { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Loading, ScreenHeader, Segmented } from "@/components/ui";
import { ForecastSection } from "@/components/planning/forecast";
import { MonthSection } from "@/components/planning/month";
import { ReviewSection, type ReviewDrafts } from "@/components/planning/review";
import { thisMonth } from "@/lib/months";
import { qk } from "@/lib/query";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";

const SECTIONS = [{ value: "forecast", label: "Forecast" }, { value: "month", label: "Monthly plan" }, { value: "review", label: "Review" }] as const;
type Section = (typeof SECTIONS)[number]["value"];

/** The website's Planning page for the phone. The server works out every figure. */
export default function Planning() {
  const { show } = useLocalSearchParams<{ show?: string }>();
  const { data, money } = useApp();
  const qc = useQueryClient();
  const [section, setSection] = useState<Section>(SECTIONS.find((s) => s.value === show)?.value ?? "forecast");
  // The plan and the review look at the same month.
  const [month, setMonth] = useState(thisMonth);
  // Kept here so looking at another section or month never loses what was typed.
  const [drafts, setDrafts] = useState<ReviewDrafts>({});
  const fetching = useIsFetching({ queryKey: qk.planning() }) > 0;
  // Coming back from an entry or a category form: what changed there changes these figures.
  const opened = useRef(false);
  useFocusEffect(useCallback(() => {
    if (opened.current) void qc.invalidateQueries({ queryKey: qk.planning() });
    opened.current = true;
  }, [qc]));
  const canEdit = data?.workspaces.find((w) => w.id === data.activeWorkspaceId)?.role !== "viewer";
  if (!data) return <Loading />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Planning" />
      <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 }}>
        <Segmented options={[...SECTIONS]} value={section} onChange={setSection} />
      </View>
      <ScrollView
        key={section}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={fetching} onRefresh={() => void qc.refetchQueries({ queryKey: qk.planning(), type: "active" })} tintColor={colors.green} />}
      >
        {section === "forecast" ? <ForecastSection money={money} canEdit={canEdit} /> : null}
        {section === "month" ? <MonthSection month={month} setMonth={setMonth} money={money} canEdit={canEdit} /> : null}
        {section === "review" ? <ReviewSection month={month} setMonth={setMonth} money={money} drafts={drafts} setDrafts={setDrafts} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
