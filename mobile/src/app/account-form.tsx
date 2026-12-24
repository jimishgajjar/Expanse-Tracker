import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { Button, Chip, ChipRow, FormHeader, IconButton, Loading } from "@/components/ui";
import { IconColorPicker } from "@/components/icon-color-picker";
import { colors, kit } from "@/lib/theme";

// New cards are added under Credit cards, which also asks for the statement day.
const TYPES = ["bank", "cash", "savings", "investment", "wallet"];

export default function AccountForm() {
  const api = bindApi();
  const { data, reload, token, ready } = useApp();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = id ? data?.accounts.find((a) => a.id === id) : undefined;
  const isEdit = !!editing;

  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState(editing?.type ?? "bank");
  const [icon, setIcon] = useState(editing?.icon ?? "wallet");
  const [color, setColor] = useState(editing?.color ?? "#6366f1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dismiss = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  if (!ready) return <Loading />;
  if (!token) return <Redirect href="/login" />;

  async function save() {
    if (!name.trim()) return setError("Name is required.");
    setBusy(true);
    setError(null);
    try {
      const body = { name: name.trim(), type, icon, color };
      if (isEdit) await api(`/accounts/${editing!.id}`, { method: "PATCH", body });
      else await api("/accounts", { method: "POST", body });
      await reload();
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/accounts/${editing!.id}`, { method: "DELETE" });
      await reload();
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete.");
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.screen} edges={["top", "bottom"]}>
      <FormHeader title={isEdit ? "Edit account" : "New account"} onCancel={dismiss} right={isEdit ? <IconButton icon="trash-2" label="Delete" color={colors.red} onPress={remove} disabled={busy} /> : undefined} />

      <ScrollView contentContainerStyle={{ padding: 16, gap: 20 }} keyboardShouldPersistTaps="handled">
        <View>
          <Text style={s.label}>Name</Text>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="e.g. Savings" placeholderTextColor={colors.inkFaint} autoFocus={!isEdit} />
        </View>

        <View>
          <Text style={s.label}>Type</Text>
          <ChipRow>
            {(editing?.type === "card" ? [...TYPES, "card"] : TYPES).map((t) => (
              <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} active={type === t} onPress={() => setType(t)} />
            ))}
          </ChipRow>
        </View>

        <IconColorPicker icon={icon} color={color} onIcon={setIcon} onColor={setColor} />

        {error ? <Text style={s.error}>{error}</Text> : null}
      </ScrollView>

      <View style={s.footer}>
        <Button title={isEdit ? "Save changes" : "Add account"} onPress={save} busy={busy} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  label: kit.label,
  input: kit.input,
  error: { color: colors.red, fontSize: 14 },
  footer: { paddingHorizontal: 16, paddingVertical: 12 },
});
