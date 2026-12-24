import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { Button, FormHeader, IconButton, Loading, Segmented } from "@/components/ui";
import { IconColorPicker } from "@/components/icon-color-picker";
import { colors, kit } from "@/lib/theme";

export default function CategoryForm() {
  const api = bindApi();
  const { data, reload, token, ready } = useApp();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = id ? data?.categories.find((c) => c.id === id) : undefined;
  const isEdit = !!editing;

  const [name, setName] = useState(editing?.name ?? "");
  const [kind, setKind] = useState<"income" | "expense">(editing?.kind ?? "expense");
  const [icon, setIcon] = useState(editing?.icon ?? "tag");
  const [color, setColor] = useState(editing?.color ?? "#64748b");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dismiss = () => (router.canGoBack() ? router.back() : router.replace("/categories"));

  if (!ready) return <Loading />;
  if (!token) return <Redirect href="/login" />;

  async function save() {
    if (!name.trim()) return setError("Name is required.");
    setBusy(true);
    setError(null);
    try {
      const body = { name: name.trim(), kind, icon, color };
      if (isEdit) await api(`/categories/${editing!.id}`, { method: "PATCH", body });
      else await api("/categories", { method: "POST", body });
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
      await api(`/categories/${editing!.id}`, { method: "DELETE" });
      await reload();
      dismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete.");
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.screen} edges={["top", "bottom"]}>
      <FormHeader title={isEdit ? "Edit category" : "New category"} onCancel={dismiss} right={isEdit ? <IconButton icon="trash-2" label="Delete" color={colors.red} onPress={remove} disabled={busy} /> : undefined} />

      <ScrollView contentContainerStyle={{ padding: 16, gap: 20 }} keyboardShouldPersistTaps="handled">
        <View>
          <Text style={s.label}>Name</Text>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="e.g. Groceries" placeholderTextColor={colors.inkFaint} autoFocus={!isEdit} />
        </View>

        <Segmented options={[{ value: "expense", label: "Expense" }, { value: "income", label: "Income" }]} value={kind} onChange={setKind} tones={{ expense: colors.red, income: colors.green }} />

        <IconColorPicker icon={icon} color={color} onIcon={setIcon} onColor={setColor} />

        {error ? <Text style={s.error}>{error}</Text> : null}
      </ScrollView>

      <View style={s.footer}>
        <Button title={isEdit ? "Save changes" : "Add category"} onPress={save} busy={busy} />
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
