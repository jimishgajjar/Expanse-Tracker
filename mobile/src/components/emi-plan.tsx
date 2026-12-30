import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { format, parseISO } from "date-fns";
import { bindApi } from "@/lib/api";
import { Field } from "@/components/form";
import { Progress } from "@/components/ui";
import { colors } from "@/lib/theme";
import type { EmiPlan } from "@/lib/types";

const day = (iso: string) => format(parseISO(iso), "d MMM yyyy");
type Money = (n: number) => string;

/** How far an instalment plan is: what is paid, what is left, and what the interest costs. */
export function EmiProgress({ plan, name, money }: { plan: EmiPlan; name: string; money: Money }) {
  const short = plan.principal !== null && plan.principal - plan.total > plan.count * 0.01;
  return (
    <View style={{ gap: 10, marginTop: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={s.strong}>{plan.left ? `${plan.paid} of ${plan.count} paid` : `All ${plan.count} paid`}</Text>
        <Text style={s.soft}>{plan.left ? `${plan.left} left` : "Finished"}</Text>
      </View>
      <Progress percent={plan.percent} color={colors.green} label={`${name}, instalments paid`} />
      <View style={s.grid}>
        <Figure label="Paid so far" value={money(plan.paidAmount)} />
        <Figure label="Left to pay" value={money(plan.leftAmount)} />
        <Figure label="Total" value={money(plan.total)} />
        <Figure label="Last payment" value={plan.lastDate ? day(plan.lastDate) : "Done"} />
      </View>
      {plan.interest !== null ? (
        <Text style={s.soft}>
          {short ? `The payments add up to ${money(plan.principal! - plan.total)} less than the ${money(plan.principal!)} amount. Check the amount and the number of payments.`
            : plan.interest === 0 ? `No interest on the ${money(plan.principal!)} amount.`
            : `${money(plan.principal!)} amount plus ${money(plan.interest)} interest, about ${plan.rate}% a year.${plan.interestLeft ? ` ${money(plan.interestLeft)} of what is left is interest.` : ""}`}
        </Text>
      ) : null}
    </View>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ width: "50%", paddingVertical: 4 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={s.soft}>{label}</Text>
      <Text style={s.figure}>{value}</Text>
    </View>
  );
}

export type EmiValues = { principal: string; rate: string; count: string; paid: string };
type Worked = { key: string; payment: number | null; plan: EmiPlan | null; found: { count: number; first: string; last: string } | null };

/** The questions an instalment plan needs. The server works out the answers, so the phone has no rules of its own. */
export function EmiFields({ values: v, set, amount, onAmount, schedule, money }: {
  values: EmiValues; set: (patch: Partial<EmiValues>) => void;
  /** Null until a payment is typed; the worked out one is used until then. */
  amount: string | null; onAmount: (value: string | null, worked: number | null) => void;
  schedule: { frequency: string; nextDate: string; dueDay?: number | null; accountId: string; note: string }; money: Money;
}) {
  const api = bindApi();
  const [worked, setWorked] = useState<Worked | null>(null);
  const number = (t: string) => { const n = Number(t.trim().replace(",", ".")); return t.trim() && Number.isFinite(n) ? n : null; };
  const key = JSON.stringify({ principal: number(v.principal), interestRate: number(v.rate), maxOccurrences: number(v.count), occurrenceCount: number(v.paid) ?? 0, amount: amount === null ? null : number(amount), ...schedule });
  useEffect(() => {
    let live = true;
    const wait = setTimeout(() => {
      api<Omit<Worked, "key">>("/recurring/emi", { method: "POST", body: JSON.parse(key) }).then((r) => {
        if (!live) return;
        setWorked({ key, ...r });
        if (amount === null) onAmount(null, r.payment);
      }).catch(() => {});
    }, 400);
    return () => { live = false; clearTimeout(wait); };
    // Only a changed answer needs working out again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const now = worked?.key === key ? worked : null;
  const unit = schedule.frequency === "weekly" ? "week" : schedule.frequency === "yearly" ? "year" : "month";
  const typed = amount === null ? null : number(amount);
  const { plan = null, found = null } = now ?? {};
  const payment = worked?.payment ?? null;
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field half label="Amount financed" value={v.principal} onChangeText={(t) => set({ principal: t })} keyboardType="decimal-pad" placeholder="Price or loan" />
        <Field half label="Interest, % a year" value={v.rate} onChangeText={(t) => set({ rate: t })} keyboardType="decimal-pad" placeholder="0 if none" />
      </View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field half label={`How many ${unit}s`} value={v.count} onChangeText={(t) => set({ count: t.replace(/\D/g, "") })} keyboardType="number-pad" placeholder="For example 24" maxLength={4} />
        <Field half label="Already paid" value={v.paid} onChangeText={(t) => set({ paid: t.replace(/\D/g, "") })} keyboardType="number-pad" placeholder="0" maxLength={4} />
      </View>
      {found && String(found.count) !== v.paid ? (
        <Pressable onPress={() => set({ paid: String(found.count) })} accessibilityRole="button" style={s.tap}>
          <Text style={s.soft}>{found.count === 1 ? `1 payment like this is in your activity, on ${day(found.first)}.` : `${found.count} payments like this are in your activity, from ${day(found.first)} to ${day(found.last)}.`} <Text style={s.link}>Use {found.count}</Text></Text>
        </Pressable>
      ) : null}
      <Field label={`Payment each ${unit}`} value={amount ?? payment?.toFixed(2) ?? ""} onChangeText={(t) => onAmount(t || null, payment)} keyboardType="decimal-pad" placeholder="Worked out for you" />
      {payment !== null && typed && Math.abs(payment - typed) >= 0.01 ? (
        <Pressable onPress={() => onAmount(null, payment)} accessibilityRole="button" style={s.tap}>
          <Text style={s.soft}>The amount, interest and {unit}s work out to {money(payment)}. Keep what your bill says, or <Text style={s.link}>use {money(payment)}</Text></Text>
        </Pressable>
      ) : null}
      {plan ? (
        <View style={s.summary} accessibilityLiveRegion="polite">
          <Text style={s.strong}>{plan.left ? `${money(plan.leftAmount)} left in ${plan.left} ${plan.left === 1 ? "payment" : "payments"}, the last on ${day(plan.lastDate!)}` : "Everything is paid"}</Text>
          <Text style={s.soft}>{money(plan.paidAmount)} paid of {money(plan.total)}{plan.interest ? `, which includes ${money(plan.interest)} interest` : ""}</Text>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap" },
  strong: { fontSize: 14, fontWeight: "600", color: colors.ink, lineHeight: 20 },
  soft: { fontSize: 14, color: colors.inkSoft, lineHeight: 20 },
  figure: { fontSize: 16, fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
  link: { color: colors.green, fontWeight: "600" },
  tap: { minHeight: 44, justifyContent: "center" },
  summary: { backgroundColor: colors.cardAlt, borderRadius: 14, padding: 14, gap: 4 },
});
