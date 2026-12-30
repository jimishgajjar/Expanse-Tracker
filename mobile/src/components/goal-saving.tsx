import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Text, TextInput } from "@/components/text";
import { Button, Card, Segmented } from "@/components/ui";
import { Choice } from "@/components/form";
import { bindApi } from "@/lib/api";
import { qk } from "@/lib/query";
import { getItem, setItem } from "@/lib/storage";
import { shortDay } from "@/lib/cards";
import { colors, kit } from "@/lib/theme";
import type { useApp } from "@/lib/store";
import type { GoalPlan, GoalsData } from "@/lib/types";

type Money = ReturnType<typeof useApp>["money"];
const number = (s: string) => parseFloat(s.replace(",", "."));
const newId = () => "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

export function useGoals() {
  const api = bindApi();
  return useQuery({ queryKey: qk.goals(), queryFn: () => api<GoalsData>("/goals") });
}

/** Sends one change. The same id is reused when the person tries again, so a lost reply can't count twice. */
function useSetAside() {
  const api = bindApi();
  const qc = useQueryClient();
  const request = useRef({ key: "", id: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(goal: string, body: { account?: string; amount: number; release?: boolean }) {
    const key = JSON.stringify([goal, body]);
    if (request.current.key !== key) request.current = { key, id: newId() };
    setBusy(true);
    setError(null);
    try {
      await api(`/goals/${goal}/contribute`, { method: "POST", body: { ...body, id: request.current.id } });
      request.current = { key: "", id: "" };
      await qc.invalidateQueries({ queryKey: qk.goals() });
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { send, busy, error, setError };
}

/** Asks to set money aside when pay has just arrived. Shows nothing on any other day. */
export function PaydayPrompt({ money }: { money: Money }) {
  const { data } = useGoals();
  return data?.plan?.steps.map((step) => <PaydayCard key={step.pay} step={step} money={money} />) ?? null;
}
function PaydayCard({ step, money }: { step: GoalPlan["steps"][number]; money: Money }) {
  const { send, busy, error, setError } = useSetAside();
  const [amount, setAmount] = useState(String(step.suggested));
  const [hidden, setHidden] = useState(true);
  const later = `payday-later.${step.pay}`;
  useEffect(() => {
    let live = true;
    getItem(later).then((v) => { if (live) setHidden(v === "1"); }).catch(() => { if (live) setHidden(false); });
    return () => { live = false; };
  }, [later]);
  if (hidden) return null;
  function save() {
    const n = number(amount);
    if (!(n > 0)) return setError("Enter an amount.");
    if (n > step.free) return setError(`Only ${money.money(step.free)} is free there.`);
    void send(step.goal, { account: step.account, amount: n });
  }
  return (
    <Card style={{ marginBottom: 14, gap: 12 }}>
      <View>
        <Text style={s.title}>Pay arrived. Set some aside for {step.goalName}?</Text>
        <Text style={s.soft}>{money.money(step.received)} into {step.accountName} on {shortDay(step.date)}. {money.money(step.free)} is free there.</Text>
      </View>
      <TextInput style={kit.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" accessibilityLabel={`Amount to set aside from ${step.accountName}`} />
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button small title="Set aside" onPress={save} busy={busy} style={{ flex: 1 }} />
        <Button small kind="outline" title="Not now" onPress={() => { setHidden(true); void setItem(later, "1").catch(() => {}); }} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

/** One plain sentence on whether the goal will be reached in time. */
export function GoalPaceLine({ plan, goal, money }: { plan: GoalPlan; goal: string; money: Money }) {
  const pace = plan.paces.find((p) => p.goal === goal), basis = plan.basis;
  if (!pace || pace.status === "done" || pace.status === "undated") return null;
  if (pace.status === "late") return <Text style={[s.error, { marginTop: 12 }]}>The target date has passed with {money.money(pace.gap)} still to save.</Text>;
  const short = pace.status === "short", tone = short ? colors.red : colors.green;
  return (
    <View style={{ marginTop: 12 }}>
      {pace.status !== "unknown" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Feather name={short ? "trending-down" : "trending-up"} size={15} color={tone} />
          <Text style={{ fontSize: 14, fontWeight: "600", color: tone }}>{short ? `${money.money(pace.short)} a month short` : "On track"}</Text>
        </View>
      ) : null}
      <Text style={s.soft}>
        Needs {money.money(pace.monthly ?? 0)} a month.{" "}
        {basis
          ? `Your regular pay is about ${money.money(basis.pay)} a month and ${basis.from === "limits" ? "your category limits add up to" : "you usually spend"} ${money.money(basis.spending)}.`
          : "Once your tracker has three regular paydays, you'll see here if you're on track."}
      </Text>
    </View>
  );
}

/** Set money aside for a goal, or take it back. Without a plan it is a plain "add money" amount. */
export function SetAsideForm({ goal, plan, money, onDone }: { goal: string; plan: GoalPlan | null; money: Money; onDone: () => void }) {
  const { send, busy, error, setError } = useSetAside();
  const [mode, setMode] = useState<"add" | "back">("add");
  const [picked, setPicked] = useState("");
  const [amount, setAmount] = useState("");
  const back = mode === "back";
  const heldIn = (account: string) => plan?.held.find((h) => h.goal === goal && h.account === account)?.amount ?? 0;
  const choices = (plan?.accounts ?? []).filter((a) => !back || heldIn(a.id) > 0);
  const account = choices.find((a) => a.id === picked) ?? [...choices].sort((a, b) => b.free - a.free)[0];
  const most = (a: { id: string; free: number }) => (back ? heldIn(a.id) : Math.max(0, a.free));
  if (plan && !plan.accounts.length) return <Text style={s.soft}>Add a bank or cash account first, so there is somewhere to set money aside from.</Text>;
  async function save() {
    const n = number(amount);
    if (!(n > 0)) return setError("Enter an amount.");
    if (plan && account && n > most(account)) return setError(`Only ${money.money(most(account))} is ${back ? "set aside" : "free"} there.`);
    if (await send(goal, plan ? { account: account?.id, amount: n, release: back } : { amount: n })) onDone();
  }
  return (
    <View style={{ marginTop: 16, gap: 14 }}>
      {plan?.accounts.some((a) => heldIn(a.id) > 0) ? (
        <Segmented options={[{ value: "add", label: "Set aside" }, { value: "back", label: "Take back" }]} value={mode} onChange={(m) => { setMode(m); setError(null); }} />
      ) : null}
      {plan ? (
        <Choice label="Account" value={account?.id ?? ""} onChange={setPicked}
          options={choices.map((a) => ({ value: a.id, label: a.name, detail: `${money.money(most(a))} ${back ? "set aside" : "free"}` }))} />
      ) : null}
      <TextInput style={kit.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={colors.inkFaint} accessibilityLabel="Amount" autoFocus />
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button small title={!plan ? "Add" : back ? "Take back" : "Set aside"} onPress={save} busy={busy} style={{ flex: 1 }} />
        <Button small kind="outline" title="Cancel" onPress={onDone} style={{ flex: 1 }} />
      </View>
      {plan ? <Text style={s.soft}>This only labels the money in your tracker. No real money moves.</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 16, fontWeight: "600", color: colors.ink },
  soft: { fontSize: 13, lineHeight: 19, color: colors.inkSoft, marginTop: 3 },
  error: { fontSize: 14, color: colors.red },
});
