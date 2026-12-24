import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { bindApi } from "@/lib/api";
import { useApp } from "@/lib/store";
import { Card, FormHeader } from "@/components/ui";
import { colors, kit } from "@/lib/theme";

type Region = { code: string; name: string; currency: string; locale: string; timezone: string };
type Options = {
  settings: { currencyCode: string; chosenCountry: string | null; timezone: string | null };
  regions: Region[]; currencies: { code: string; symbol: string; label: string }[]; timezones: string[];
};
type Choice = { value: string; label: string; detail?: string };
const deviceZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ""; } };
const zoneName = (z: string) => z.replaceAll("_", " ");

/** Where the tracker is used: country, currency and time zone. Saved as soon as one is chosen. */
export function RegionSettings() {
  const api = bindApi();
  const { reload } = useApp();
  const q = useQuery({ queryKey: ["settings-options"], queryFn: () => api<Options>("/settings") });
  const [open, setOpen] = useState<"country" | "currency" | "timezone" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const o = q.data;
  const device = deviceZone();

  async function save(body: { country?: string | null; currencyCode?: string; timezone?: string | null }) {
    setBusy(true);
    setError(null);
    try {
      await api("/settings", { method: "PATCH", body });
      await Promise.all([q.refetch(), reload()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  function choose(value: string) {
    const kind = open;
    setOpen(null);
    if (!o || !kind) return;
    if (kind === "currency") return void save({ currencyCode: value });
    if (kind === "timezone") return void save({ timezone: value || null });
    // A country brings its usual currency and time zone; both can be changed afterwards.
    const region = o.regions.find((r) => r.code === value);
    void save(region ? { country: region.code, currencyCode: region.currency, timezone: region.timezone } : { country: null });
  }

  if (!o) return (
    <Card>
      <Pressable onPress={() => void q.refetch()}>
        <Text style={s.soft}>{q.error ? "Couldn't load these settings. Tap to try again." : "Loading…"}</Text>
      </Pressable>
    </Card>
  );

  const currency = o.currencies.find((c) => c.code === o.settings.currencyCode);
  const rows: { key: "country" | "currency" | "timezone"; label: string; value: string }[] = [
    { key: "country", label: "Country", value: o.regions.find((r) => r.code === o.settings.chosenCountry)?.name ?? "Not set" },
    { key: "currency", label: "Currency", value: currency ? `${currency.label} (${currency.symbol})` : o.settings.currencyCode },
    { key: "timezone", label: "Time zone", value: o.settings.timezone ? zoneName(o.settings.timezone) : "Not set (uses UTC)" },
  ];
  const choices: Choice[] = open === "country" ? [{ value: "", label: "Not listed or not set" }, ...o.regions.map((r) => ({ value: r.code, label: r.name }))]
    : open === "currency" ? o.currencies.map((c) => ({ value: c.code, label: c.label, detail: `${c.code}, ${c.symbol}` }))
    : open === "timezone" ? [{ value: "", label: "Not set (uses UTC)" }, ...o.timezones.map((z) => ({ value: z, label: zoneName(z) }))] : [];

  return (
    <>
      <Card style={{ padding: 0, marginBottom: 8 }}>
        {rows.map((r, i) => (
          <Pressable key={r.key} disabled={busy} onPress={() => setOpen(r.key)} accessibilityRole="button" accessibilityLabel={`${r.label}: ${r.value}`}
            style={[s.row, i > 0 && kit.divider]}>
            <Text style={s.label}>{r.label}</Text>
            <Text style={s.value} numberOfLines={1}>{r.value}</Text>
            <Feather name="chevron-right" size={18} color={colors.inkFaint} />
          </Pressable>
        ))}
      </Card>
      {device && device !== o.settings.timezone ? (
        <Pressable disabled={busy} onPress={() => void save({ timezone: device })} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={s.link}>Use this phone&apos;s time zone ({zoneName(device)})</Text>
        </Pressable>
      ) : null}
      {error ? <Text style={{ color: colors.red, fontSize: 13 }} accessibilityRole="alert">{error}</Text> : null}
      <Text style={s.soft}>It decides suggestions, how numbers are written, and what counts as today. Changing the currency changes only the symbol; no amount is converted.</Text>
      <Picker title={rows.find((r) => r.key === open)?.label ?? ""} visible={!!open} choices={choices}
        selected={open === "country" ? o.settings.chosenCountry ?? "" : open === "currency" ? o.settings.currencyCode : o.settings.timezone ?? ""}
        onChoose={choose} onClose={() => setOpen(null)} />
    </>
  );
}

/** A long list with a search box, for choices too many to show as chips. */
function Picker({ title, visible, choices, selected, onChoose, onClose }: { title: string; visible: boolean; choices: Choice[]; selected: string; onChoose: (v: string) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return words ? choices.filter((c) => `${c.label} ${c.detail ?? ""}`.toLowerCase().includes(words)) : choices;
  }, [choices, search]);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} onShow={() => setSearch("")}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
        <FormHeader title={title} onCancel={onClose} />
        <TextInput style={s.search} value={search} onChangeText={setSearch} placeholder="Search" placeholderTextColor={colors.inkFaint} autoCorrect={false} autoCapitalize="none" accessibilityLabel={`Search ${title}`} />
        <FlatList data={shown} keyExtractor={(c) => c.value || "none"} keyboardShouldPersistTaps="handled" initialNumToRender={20}
          ListEmptyComponent={<Text style={[s.soft, { padding: 16 }]}>Nothing matches. Try a shorter search.</Text>}
          renderItem={({ item }) => (
            <Pressable onPress={() => onChoose(item.value)} accessibilityRole="button" accessibilityState={{ selected: item.value === selected }} style={s.option}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 16 }}>{item.label}</Text>
                {item.detail ? <Text style={s.soft}>{item.detail}</Text> : null}
              </View>
              {item.value === selected ? <Feather name="check" size={18} color={colors.green} /> : null}
            </Pressable>
          )} />
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 },
  label: { fontSize: 16, fontWeight: "500", color: colors.ink },
  value: { flex: 1, fontSize: 15, color: colors.inkSoft, textAlign: "right" },
  soft: { fontSize: 14, color: colors.inkSoft, lineHeight: 20 },
  link: { color: colors.green, fontSize: 14, fontWeight: "600" },
  search: { ...kit.input, margin: 16, marginTop: 8, borderRadius: 999, paddingHorizontal: 18 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingHorizontal: 20, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
});
