import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { Redirect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { qk } from "@/lib/query";
import { Button, FormHeader, Loading } from "@/components/ui";
import { DateField } from "@/components/form";
import { COLOR_CHOICES } from "@/components/icon-color-picker";
import { colors, kit } from "@/lib/theme";

export default function GoalForm() {
  const api = bindApi();
  const { token, ready } = useApp();
  const router = useRouter();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState("");
  const [color, setColor] = useState(COLOR_CHOICES[1]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dismiss = () => (router.canGoBack() ? router.back() : router.replace("/goals"));
  if (!ready) return <Loading />;
  if (!token) return <Redirect href="/login" />;

  async function save() {
    const t = parseFloat(target.replace(",", "."));
    if (!name.trim()) return setError("Name your goal.");
    if (!t || t <= 0) return setError("Target must be greater than 0.");
    if (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return setError("Enter the date as year-month-day, like 2028-07-31.");
    setBusy(true);
    setError(null);
    try {
      await api("/goals", {
        method: "POST",
        body: { name: name.trim(), targetAmount: t, deadline: deadline || null, color },
      });
      await qc.invalidateQueries({ queryKey: qk.goals() });
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.screen} edges={["top", "bottom"]}>
      <FormHeader title="New goal" onCancel={dismiss} />

      <ScrollView contentContainerStyle={{ padding: 16, gap: 20 }} keyboardShouldPersistTaps="handled">
        <View>
          <Text style={s.label}>Name</Text>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="e.g. Emergency fund" placeholderTextColor={colors.inkFaint} autoFocus />
        </View>
        <View>
          <Text style={s.label}>Target amount</Text>
          <TextInput style={s.input} value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.inkFaint} />
        </View>
        <DateField label="Target date (optional)" value={deadline} onChange={setDeadline} hint="With a date, the app shows if you're on track. Set money aside after you add the goal." />
        <View>
          <Text style={s.label}>Color</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {COLOR_CHOICES.map((c) => (
              <Pressable key={c} accessibilityRole="button" accessibilityLabel={`Colour ${c}`} accessibilityState={{ selected: color === c }} onPress={() => setColor(c)} style={[s.swatch, { backgroundColor: c }, color === c && s.swatchActive]} />
            ))}
          </View>
        </View>
        {error ? <Text style={s.error}>{error}</Text> : null}
      </ScrollView>

      <View style={s.footer}>
        <Button title="Add goal" onPress={save} busy={busy} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  label: kit.label,
  input: kit.input,
  swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 4, borderColor: "transparent" },
  swatchActive: { borderColor: colors.ink },
  error: { color: colors.red, fontSize: 14 },
  footer: { paddingHorizontal: 16, paddingVertical: 12 },
});
