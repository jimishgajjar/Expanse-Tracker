import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type TextInputProps } from "react-native";
import { Feather } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandMark } from "@/components/brand";
import { MoneyStream } from "@/components/money-stream";
import { Text, TextInput } from "@/components/text";
import { colors, fonts, kit } from "@/lib/theme";

/** Sign-in pages, as on the website: the money streams on deep green, with the form as a rounded sheet below. */
export function AuthScreen({ title, sub, locked = false, onBack, children }: {
  title: string; sub?: string; locked?: boolean; onBack?: () => void; children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.deep }}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false} overScrollMode="never">
          <View style={[s.top, { paddingTop: insets.top + 12 }]}>
            <MoneyStream locked={locked} />
            <View style={s.brand}>
              {onBack ? (
                <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={{ marginLeft: -6 }}>
                  <Feather name="chevron-left" size={28} color={colors.deepInk} />
                </Pressable>
              ) : null}
              <BrandMark size={32} color={colors.deepInk} />
              <Text style={s.name}>Expense Tracker</Text>
            </View>
          </View>
          <View style={[s.sheet, { paddingBottom: insets.bottom + 24 }]}>
            <View style={s.column}>
              <Text style={s.title} accessibilityRole="header">{title}</Text>
              {sub ? <Text style={s.sub}>{sub}</Text> : null}
              <View style={{ marginTop: 26, gap: 16 }}>{children}</View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** A labelled field with an icon. A password can be shown while it is typed. */
export function AuthField({ label, icon, secret = false, ...input }: { label: string; icon: keyof typeof Feather.glyphMap; secret?: boolean } & TextInputProps) {
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <Text style={kit.label}>{label}</Text>
      <View style={[s.field, focused && { borderColor: colors.green }]}>
        <Feather name={icon} size={18} color={colors.inkSoft} />
        <TextInput {...input} accessibilityLabel={label} secureTextEntry={secret && !shown} style={s.input}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
        {secret ? (
          <Pressable onPress={() => setShown((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={shown ? "Hide password" : "Show password"}>
            <Feather name={shown ? "eye-off" : "eye"} size={18} color={colors.inkSoft} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function AuthError({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <View style={s.error}>
      <Feather name="alert-circle" size={17} color={colors.red} />
      <Text style={{ flex: 1, color: colors.red, fontSize: 14, lineHeight: 20 }} accessibilityRole="alert">{children}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flex: 1, minHeight: 250, paddingHorizontal: 20, overflow: "hidden" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  name: { color: colors.deepInk, fontFamily: fonts.display, fontSize: 18, letterSpacing: -0.2 },
  sheet: { marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.bg, paddingHorizontal: 22, paddingTop: 30 },
  column: { width: "100%", maxWidth: 420, alignSelf: "center" },
  title: { fontFamily: fonts.display, fontSize: 32, letterSpacing: -1, color: colors.ink },
  sub: { fontSize: 16, lineHeight: 23, color: colors.inkSoft, marginTop: 6 },
  field: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 14, paddingHorizontal: 14, backgroundColor: colors.card },
  input: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 12, color: colors.ink },
  error: { flexDirection: "row", gap: 8, backgroundColor: colors.redSoft, borderRadius: 14, padding: 12 },
});
