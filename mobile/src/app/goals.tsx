import { useState } from "react";
import { Alert, Platform, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { Button, Card, Empty, IconButton, Loading, Progress, ScreenHeader } from "@/components/ui";
import { GoalPaceLine, PaydayPrompt, SetAsideForm, useGoals } from "@/components/goal-saving";
import { format, parseISO } from "date-fns";
import { colors, readable } from "@/lib/theme";
import type { Goal } from "@/lib/types";

export default function Goals() {
  const api = bindApi();
  const { money, data } = useApp();
  const router = useRouter();
  const q = useGoals();
  const goals = q.data?.goals ?? [];
  const plan = q.data?.plan ?? null;
  const canEdit = data?.workspaces.find((w) => w.id === data.activeWorkspaceId)?.role !== "viewer";
  const [openId, setOpenId] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);

  function remove(g: Goal) {
    const go = async () => {
      setFailed(null);
      try {
        await api(`/goals/${g.id}`, { method: "DELETE" });
        await q.refetch();
      } catch (e) {
        setFailed({ id: g.id, message: e instanceof Error ? e.message : "Couldn't delete this goal." });
      }
    };
    const title = `Delete "${g.name}"?`, text = "This can't be undone.";
    if (Platform.OS === "web") { if (window.confirm(`${title} ${text}`)) void go(); return; }
    Alert.alert(title, text, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => void go() }]);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScreenHeader title="Savings goals" right={canEdit ? <IconButton icon="plus" label="Add a goal" color={colors.green} onPress={() => router.push("/goal-form")} /> : undefined} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => void q.refetch()} tintColor={colors.green} />}
      >
        {q.isLoading ? (
          <View style={{ paddingTop: 60 }}>
            <Loading />
          </View>
        ) : q.isError && !q.data ? (
          <Empty icon="wifi-off" text="Couldn't load your goals." action={<Button small title="Try again" onPress={() => void q.refetch()} />} />
        ) : goals.length === 0 ? (
          <Empty icon="target" text="No goals yet. Set an amount to save toward and watch it fill." action={canEdit ? <Button small title="Add a goal" onPress={() => router.push("/goal-form")} /> : undefined} />
        ) : (
          <>
            <PaydayPrompt money={money} />
            {goals.map((g) => {
              const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;
              return (
                <Card key={g.id} style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <Text style={s.name}>{g.name}</Text>
                    {canEdit ? <IconButton plain icon="trash-2" label={`Delete ${g.name}`} color={colors.inkFaint} onPress={() => remove(g)} /> : null}
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                    <Text style={[s.saved, { color: readable(g.color) }]}>{money.money(g.savedAmount)}</Text>
                    <Text style={s.target}>
                      of {money.money(g.targetAmount)} · {pct}%
                    </Text>
                  </View>
                  <View style={{ marginTop: 14 }}><Progress percent={pct} color={g.color} label={`${g.name}, saved so far`} /></View>
                  {g.deadline ? <Text style={[s.target, { marginTop: 10 }]}>Target date {format(parseISO(g.deadline), "d MMM yyyy")}</Text> : null}
                  {plan ? <GoalPaceLine plan={plan} goal={g.id} money={money} /> : null}
                  {failed?.id === g.id ? <Text style={{ color: colors.red, fontSize: 14, marginTop: 12 }} accessibilityRole="alert">{failed.message}</Text> : null}
                  {!canEdit ? null : openId === g.id ? (
                    <SetAsideForm goal={g.id} plan={plan} money={money} onDone={() => setOpenId(null)} />
                  ) : (
                    <Button small kind="soft" icon="plus" title={plan ? "Set aside" : "Add money"} onPress={() => setOpenId(g.id)} style={{ marginTop: 16, alignSelf: "flex-start" }} />
                  )}
                </Card>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  name: { flex: 1, fontSize: 18, fontWeight: "600", letterSpacing: -0.3, color: colors.ink },
  saved: { fontSize: 26, fontWeight: "600", letterSpacing: -0.8, fontVariant: ["tabular-nums"] },
  target: { fontSize: 14, color: colors.inkSoft },
});
