import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { useQuery } from "@tanstack/react-query";
import { bindApi } from "@/lib/api";
import { qk, queryClient } from "@/lib/query";
import type { Budget } from "@/lib/types";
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
  const budgets = useQuery({ queryKey: qk.budgets(), queryFn: () => api<{ budgets: Budget[] }>("/budgets"), enabled: !!token && isEdit });
  const current = budgets.data?.budgets.find((b) => b.categoryId === id)?.budget;
  // Null until typed in, so the saved limit shows once it loads and an untouched field changes nothing.
  const [limit, setLimit] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dismiss = () => (router.canGoBack() ? router.back() : router.replace("/categories"));

  if (!ready) return <Loading />;
  if (!token) return <Redirect href="/login" />;

  async function save() {
    if (!name.trim()) return setError("Name is required.");
    const text = (limit ?? "").trim().replace(",", ".");
    if (kind === "expense" && text && !(Number(text) > 0 && Number.isFinite(Number(text)))) return setError("Enter a limit greater than 0, or leave it empty.");
    setBusy(true);
    setError(null);
    try {
      const body = { name: name.trim(), kind, icon, color };
      // Remember a category made on an earlier try, so retrying never makes a second one.
      let target = editing?.id ?? createdId;
      if (target) await api(`/categories/${target}`, { method: "PATCH", body });
      else {
        target = (await api<{ id: string }>("/categories", { method: "POST", body })).id;
        setCreatedId(target);
      }
      if (kind === "expense" && limit !== null) {
        if (text) await api("/budgets", { method: "POST", body: { categoryId: target, amount: Number(text) } });
        else if (isEdit) await api(`/budgets/${target}`, { method: "DELETE" });
      }
      void queryClient.invalidateQueries({ queryKey: qk.budgets() });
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

        {kind === "expense" ? (
          <View>
            <Text style={s.label}>Monthly limit</Text>
            <TextInput style={s.input} value={limit ?? (current != null ? String(current) : "")} onChangeText={setLimit} keyboardType="decimal-pad" placeholder="No limit" placeholderTextColor={colors.inkFaint} accessibilityLabel="Monthly limit" />
            <Text style={s.hint}>The most you want to spend here each month. You are warned when an expense goes over it.</Text>
          </View>
        ) : null}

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
  hint: { color: colors.inkSoft, fontSize: 13, lineHeight: 19, marginTop: 8 },
  error: { color: colors.red, fontSize: 14 },
  footer: { paddingHorizontal: 16, paddingVertical: 12 },
});
