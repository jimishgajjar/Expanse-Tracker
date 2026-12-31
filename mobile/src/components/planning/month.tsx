import { Pressable, StyleSheet, View } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Text } from "@/components/text";
import { Button, Card, DeepPanel, Empty, IconBubble, Progress, SectionTitle } from "@/components/ui";
import { Line, MonthBar, Note, Waiting, deep, type Money } from "@/components/planning/parts";
import { bindApi } from "@/lib/api";
import { monthName, thisMonth } from "@/lib/months";
import { qk } from "@/lib/query";
import { colors, kit } from "@/lib/theme";
import type { MonthPlan } from "@/lib/types";

export function MonthSection({ month, setMonth, money, canEdit }: { month: string; setMonth: (month: string) => void; money: Money; canEdit: boolean }) {
  const api = bindApi();
  const router = useRouter();
  const latest = thisMonth();
  const q = useQuery({
    queryKey: qk.planning("month", month), queryFn: () => api<{ plan: MonthPlan }>(month === latest ? "/planning/month" : `/planning/month?month=${month}`),
    refetchOnMount: "always", placeholderData: keepPreviousData,
  });
  const p = q.data?.plan;

  return (
    <View>
      <MonthBar month={month} shown={p && !q.isPlaceholderData ? p.month : month} latest={latest} onChange={setMonth} />
      {!p || (q.isError && q.isPlaceholderData) ? <Waiting failed={q.error} onRetry={() => void q.refetch()} /> : (
        <View style={q.isPlaceholderData && { opacity: 0.6 }}>
          {p.limits.length === 0 ? (
            <Empty icon="sliders" text="No category limits yet. Set one and see here what is left to spend."
              action={canEdit ? <Button small title="Choose a category" onPress={() => router.push("/categories")} /> : undefined} />
          ) : (
            <>
              <DeepPanel>
                <Text style={deep.soft}>{p.left < 0 ? "Over your limits by" : p.isCurrent ? "Left to spend this month" : `Left over in ${monthName(p.month)}`}</Text>
                <Text style={deep.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{money.money(p.left)}</Text>
                <Text style={deep.soft}>{money.money(p.spent)} spent of {money.money(p.limit)}</Text>
                {p.daysLeft === 1 ? <Text style={deep.soft}>Today is the last day</Text> : p.perDay !== null ? <Text style={deep.soft}>About {money.money(p.perDay)} a day for {p.daysLeft} days</Text> : null}
              </DeepPanel>

              <SectionTitle>Category limits</SectionTitle>
              <Card style={{ padding: 0 }}>
                {p.limits.map((l, i) => <Limit key={l.id} limit={l} first={i === 0} money={money} onPress={canEdit ? () => router.push(`/category-form?id=${l.id}`) : undefined} />)}
              </Card>
              {canEdit ? <Note>Tap a category to change its limit.{p.isCurrent ? "" : " Past months are compared with today's limits."}</Note> : null}
            </>
          )}
          {p.other > 0 ? <Card style={{ padding: 0, marginTop: 18 }}><Line first label="Everything else" detail="Spending in categories without a limit" value={money.money(p.other)} /></Card> : null}
          {p.allocations.length ? (
            <>
              <SectionTitle>Planned amounts</SectionTitle>
              <Card style={{ padding: 0 }}>
                {p.allocations.map((a, i) => (
                  <Line key={a.id} first={i === 0} label={a.name} value={a.left < 0 ? `${money.money(a.left)} over` : `${money.money(a.left)} left`} color={a.left < 0 ? colors.red : undefined}
                    detail={[`${money.money(a.spent)} spent of ${money.money(a.amount)}`, a.carried ? `${money.signed(a.carried)} carried over` : "", a.moved ? `${money.signed(a.moved)} moved` : ""].filter(Boolean).join(", ")} />
                ))}
              </Card>
              <Note>Planned on the website, with money carried over or moved between categories.</Note>
            </>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Limit({ limit: l, first, money, onPress }: { limit: MonthPlan["limits"][number]; first: boolean; money: Money; onPress?: () => void }) {
  const left = l.limit - l.spent, over = left < 0, used = l.limit > 0 ? (l.spent / l.limit) * 100 : 100;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} accessibilityHint={onPress ? "Changes the limit" : undefined}
      style={({ pressed }) => [s.limit, !first && kit.divider, pressed && { backgroundColor: colors.hover }]}>
      <IconBubble icon={l.icon} label={l.name} color={l.color} />
      <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
          <Text style={s.name}>{l.name}</Text>
          <Text style={[s.left, over && { color: colors.red }]}>{money.money(left)} {over ? "over" : "left"}</Text>
        </View>
        <Progress percent={used} color={over ? colors.red : used >= 80 ? colors.yellow : colors.green} label={`${l.name} limit used`} />
        <Text style={s.soft}>{money.money(l.spent)} of {money.money(l.limit)}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  limit: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  name: { flex: 1, fontSize: 15, fontWeight: "500", color: colors.ink },
  left: { fontSize: 15, fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
  soft: { fontSize: 13, color: colors.inkSoft, fontVariant: ["tabular-nums"] },
});
