import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Text } from "@/components/text";
import { isDark, colors, fonts, kit, radius, readable, tint } from "@/lib/theme";
import { LucideIcon } from "@/lib/icons";

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** The deep green panel: one per screen, for the figure that screen is about. */
export function DeepPanel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.deep, style]}>{children}</View>;
}

type ButtonKind = "primary" | "soft" | "outline" | "danger";
/** Fully round, like the website's. `soft` is mint, `danger` is a quiet red. */
export function Button({ title, onPress, busy = false, disabled = false, kind = "primary", icon, small = false, color, style, accessibilityLabel }: {
  title: string; onPress: () => void; busy?: boolean; disabled?: boolean; kind?: ButtonKind; icon?: keyof typeof Feather.glyphMap;
  small?: boolean; color?: string; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const ink = kind === "primary" ? colors.onAccent : kind === "soft" ? colors.mintInk : kind === "danger" ? colors.red : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: busy || disabled, busy }}
      style={({ pressed }) => [
        styles.button, small && styles.buttonSmall, styles[kind], color ? { backgroundColor: color } : null, style,
        (busy || disabled) && { opacity: 0.55 }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
      ]}
    >
      {busy ? <ActivityIndicator color={ink} /> : (
        <>
          {icon ? <Feather name={icon} size={small ? 15 : 17} color={ink} /> : null}
          <Text style={{ color: ink, fontSize: small ? 14 : 16, fontWeight: "600" }} numberOfLines={1}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

/** A round 44px icon button for headers. */
export function IconButton({ icon, label, onPress, color = colors.ink, disabled = false, plain = false }: {
  icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void; color?: string; disabled?: boolean; plain?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [styles.iconButton, !plain && styles.iconButtonFill, pressed && { backgroundColor: colors.hover }, disabled && { opacity: 0.45 }]}>
      <Feather name={icon} size={20} color={color} />
    </Pressable>
  );
}

/** The top of a page you arrive at from another one: back, its name, and up to a few actions. */
export function ScreenHeader({ title, onBack, right }: { title?: string; onBack?: () => void; right?: React.ReactNode }) {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <IconButton icon="chevron-left" label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/home")))} />
      <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">{title}</Text>
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
}

/** The top of a form: close it, its name, and at most one action. */
export function FormHeader({ title, onCancel, right }: { title: string; onCancel: () => void; right?: React.ReactNode }) {
  return (
    <View style={styles.header}>
      <IconButton icon="x" label="Cancel" onPress={onCancel} />
      <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">{title}</Text>
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
}

/** A section's name with an optional action beside it. */
export function SectionTitle({ children, action, style }: { children: React.ReactNode; action?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.section, style]}>
      <Text style={kit.section} accessibilityRole="header">{children}</Text>
      {action}
    </View>
  );
}

export function TextLink({ title, onPress, icon, color = colors.green }: { title: string; onPress: () => void; icon?: keyof typeof Feather.glyphMap; color?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      {icon ? <Feather name={icon} size={16} color={color} /> : null}
      <Text style={{ color, fontSize: 14, fontWeight: "600" }}>{title}</Text>
    </Pressable>
  );
}

/** One choice in a row of them. Takes the colour of the thing it stands for. */
export function Chip({ label, color = colors.green, active, onPress, detail, role = "button" }: {
  label: string; color?: string; active: boolean; onPress: () => void; detail?: string; role?: "button" | "radio" | "checkbox";
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole={role} accessibilityState={role === "checkbox" ? { checked: active } : { selected: active }}
      style={[styles.chip, active && { backgroundColor: tint(color), borderColor: readable(color) }]}>
      <Text style={[styles.chipText, active && { color: readable(color) }]}>{label}</Text>
      {detail ? <Text style={styles.chipDetail}>{detail}</Text> : null}
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>;
}

/** Two to four choices in one track. `tones` colours the chosen one, such as red for an expense. */
export function Segmented<T extends string>({ options, value, onChange, tones, style }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; tones?: Partial<Record<T, string>>; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.track, style]}>
      {options.map((o) => {
        const on = o.value === value, tone = tones?.[o.value];
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={[styles.segment, on && { backgroundColor: tone ?? (isDark ? colors.greenSoft : colors.card) }]}>
            <Text style={[styles.segmentText, on && { color: tone ? colors.onAccent : colors.ink }]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Progress({ percent, color, label }: { percent: number; color: string; label?: string }) {
  const now = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now }}>
      <View style={{ height: "100%", width: `${now}%`, borderRadius: 5, backgroundColor: color }} />
    </View>
  );
}

/** Rounded square showing the account or category's lucide icon (same set as the web),
    falling back to the first letter of the label. */
export function IconBubble({ icon, label, color, size = 40 }: { icon?: string | null; label?: string; color?: string; size?: number }) {
  const c = color || colors.inkSoft;
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.32), backgroundColor: tint(c), alignItems: "center", justifyContent: "center" }}>
      {icon ? (
        <LucideIcon name={icon} size={Math.round(size * 0.48)} color={readable(c)} />
      ) : (
        <Text style={{ color: readable(c), fontWeight: "700", fontSize: size * 0.4 }}>{(label || "?").slice(0, 1).toUpperCase()}</Text>
      )}
    </View>
  );
}

export function Pill({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ backgroundColor: tint(color), borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text style={{ color: readable(color), fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

/** What to do when a page has nothing on it yet. */
export function Empty({ icon, text, action }: { icon: keyof typeof Feather.glyphMap; text: string; action?: React.ReactNode }) {
  return (
    <Card style={{ alignItems: "center", gap: 14, paddingVertical: 36, paddingHorizontal: 24 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.greenSoft, alignItems: "center", justifyContent: "center" }}>
        <Feather name={icon} size={24} color={colors.mintInk} />
      </View>
      <Text style={{ color: colors.inkSoft, fontSize: 15, lineHeight: 22, textAlign: "center" }}>{text}</Text>
      {action}
    </Card>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator color={colors.green} />
    </View>
  );
}

export function ErrorView({ message, onRetry, onSignOut }: { message: string; onRetry: () => void; onSignOut?: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={{ fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.4, marginBottom: 8 }}>Couldn&apos;t load your data</Text>
      <Text style={{ color: colors.inkSoft, fontSize: 15, lineHeight: 21, textAlign: "center", paddingHorizontal: 36, marginBottom: 20 }}>{message}</Text>
      <Button title="Try again" onPress={onRetry} style={{ minWidth: 180 }} />
      {onSignOut ? <Button title="Sign out" kind="outline" onPress={onSignOut} style={{ marginTop: 10, minWidth: 180 }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.cardEdge, padding: 16, overflow: "hidden" },
  deep: { backgroundColor: colors.deep, borderRadius: 26, padding: 20, overflow: "hidden" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  button: { minHeight: 52, borderRadius: radius.pill, paddingHorizontal: 20, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  buttonSmall: { minHeight: 44, paddingHorizontal: 14, gap: 6 },
  primary: { backgroundColor: colors.green },
  soft: { backgroundColor: colors.greenSoft },
  outline: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderStrong },
  danger: { backgroundColor: colors.redSoft },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  iconButtonFill: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardEdge },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  headerTitle: { flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: 20, letterSpacing: -0.4, color: colors.ink },
  headerRight: { flexDirection: "row", gap: 6 },
  section: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 28, marginBottom: 12 },
  chip: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.pill, paddingHorizontal: 16, minHeight: 44, justifyContent: "center", backgroundColor: colors.card },
  chipText: { fontSize: 14, fontWeight: "600", color: colors.inkSoft },
  chipDetail: { fontSize: 12, color: colors.inkSoft, fontVariant: ["tabular-nums"] },
  track: { flexDirection: "row", backgroundColor: colors.cardAlt, borderRadius: radius.pill, padding: 4, gap: 2 },
  segment: { flex: 1, minHeight: 40, paddingHorizontal: 10, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segmentText: { fontSize: 14, fontWeight: "600", color: colors.inkSoft },
  progress: { height: 8, borderRadius: 5, backgroundColor: colors.cardAlt, overflow: "hidden" },
});
