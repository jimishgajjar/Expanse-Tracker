import { useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View, type TextInputProps } from "react-native";
import { Text, TextInput } from "@/components/text";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Feather } from "@expo/vector-icons";
import { format, parseISO } from "date-fns";
import { Button, Chip, ChipRow, FormHeader } from "@/components/ui";
import { colors, kit } from "@/lib/theme";

/** A full-screen form: Cancel and a title on top, the fields, then one save button. */
export function FormScreen({ title, onCancel, onSave, saveLabel, busy, disabled, error, children }: {
  title: string; onCancel: () => void; onSave: () => void; saveLabel: string; busy: boolean; disabled?: boolean; error: string | null; children: ReactNode;
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <FormHeader title={title} onCancel={onCancel} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 20 }} keyboardShouldPersistTaps="handled">
        {children}
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      </ScrollView>
      <View style={s.footer}>
        <Button title={saveLabel} onPress={onSave} busy={busy} disabled={disabled} />
      </View>
    </SafeAreaView>
  );
}

/** `half` shares a row with another field. */
export function Field({ label, hint, half, style, ...input }: { label: string; hint?: string; half?: boolean } & TextInputProps) {
  return (
    <View style={half ? { flex: 1, minWidth: 0 } : undefined}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} style={[s.input, style]} placeholderTextColor={colors.inkFaint} {...input} />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

/** One choice out of a few, as a row of chips that scrolls sideways when it is long. */
export function Choice<T extends string>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string; detail?: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <View>
      <Text style={s.label}>{label}</Text>
      <ChipRow>
        {options.map((o) => <Chip key={o.value} role="radio" label={o.label} detail={o.detail} active={o.value === value} onPress={() => onChange(o.value)} />)}
      </ChipRow>
    </View>
  );
}

/** A date shown in words; tapping it opens the phone's own date picker. */
export function DateField({ label, value, onChange, hint }: { label: string; value: string; onChange: (iso: string) => void; hint?: string }) {
  const [open, setOpen] = useState(false);
  if (Platform.OS === "web") return <Field label={label} hint={hint ?? "Year-month-day"} value={value} onChangeText={onChange} placeholder="2026-12-11" autoCapitalize="none" />;
  return (
    <View>
      <Text style={s.label}>{label}</Text>
      <Pressable style={[s.input, { flexDirection: "row", alignItems: "center", gap: 8 }]} onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityLabel={`${label}, ${value || "not set"}`}>
        <Feather name="calendar" size={15} color={colors.inkSoft} />
        <Text style={{ fontSize: 16, color: value ? colors.ink : colors.inkFaint }}>{value ? format(parseISO(value), "EEE, d MMM yyyy") : "Pick a date"}</Text>
      </Pressable>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
      {open ? (
        <DateTimePicker value={value ? parseISO(value) : new Date()} mode="date" display={Platform.OS === "ios" ? "inline" : "default"}
          onChange={(_e, picked) => { if (Platform.OS !== "ios") setOpen(false); if (picked) onChange(format(picked, "yyyy-MM-dd")); }} />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  label: kit.label,
  hint: { fontSize: 13, color: colors.inkSoft, marginTop: 8, lineHeight: 19 },
  input: kit.input,
  error: { color: colors.red, fontSize: 14 },
  footer: { paddingHorizontal: 16, paddingVertical: 12 },
});
