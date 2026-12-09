import { useState, type ReactNode } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View, type TextInputProps } from "react-native";
import { Text, TextInput } from "@/components/text";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Feather } from "@expo/vector-icons";
import { format, parseISO } from "date-fns";
import { colors, radius } from "@/lib/theme";

/** A full-screen form: Cancel and a title on top, the fields, then one save button. */
export function FormScreen({ title, onCancel, onSave, saveLabel, busy, disabled, error, children }: {
  title: string; onCancel: () => void; onSave: () => void; saveLabel: string; busy: boolean; disabled?: boolean; error: string | null; children: ReactNode;
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <View style={s.header}>
        <Pressable onPress={onCancel} hitSlop={12} accessibilityRole="button"><Text style={s.cancel}>Cancel</Text></Pressable>
        <Text style={s.title} accessibilityRole="header">{title}</Text>
        <View style={{ width: 54 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18 }} keyboardShouldPersistTaps="handled">
        {children}
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      </ScrollView>
      <View style={s.footer}>
        <Pressable style={[s.save, (busy || disabled) && { opacity: 0.5 }]} onPress={onSave} disabled={busy || disabled} accessibilityRole="button">
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.saveText}>{saveLabel}</Text>}
        </Pressable>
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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[s.chip, on && { backgroundColor: colors.greenSoft, borderColor: colors.green }]}>
              <Text style={[s.chipText, on && { color: colors.green }]}>{o.label}</Text>
              {o.detail ? <Text style={s.chipDetail}>{o.detail}</Text> : null}
            </Pressable>
          );
        })}
      </ScrollView>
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
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  cancel: { fontSize: 16, color: colors.inkSoft },
  title: { fontSize: 16, color: colors.ink, fontFamily: "SourceSerif4_600SemiBold" },
  label: { fontSize: 13, fontWeight: "600", color: colors.inkSoft, marginBottom: 8 },
  hint: { fontSize: 12, color: colors.inkSoft, marginTop: 6, lineHeight: 17 },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 48, paddingVertical: 12, fontSize: 16, color: colors.ink, backgroundColor: colors.card },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 44, justifyContent: "center", backgroundColor: colors.card },
  chipText: { fontSize: 14, fontWeight: "600", color: colors.ink },
  chipDetail: { fontSize: 11, color: colors.inkSoft, fontVariant: ["tabular-nums"] },
  error: { color: colors.red, fontSize: 14 },
  footer: { padding: 16, borderTopWidth: 1, borderTopColor: colors.border },
  save: { backgroundColor: colors.green, borderRadius: radius.md, paddingVertical: 15, alignItems: "center" },
  saveText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
