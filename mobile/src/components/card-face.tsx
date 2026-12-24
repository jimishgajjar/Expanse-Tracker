import { StyleSheet, View } from "react-native";
import { Text } from "@/components/text";
import { Guilloche } from "@/components/brand";
import { Feather } from "@expo/vector-icons";
import type { CardLook } from "@/lib/types";

/** A credit card drawn like the one in your wallet. Never holds more than the last 4 digits. */
export function CardFace({ name, last4, holder, look, small = false }: {
  name: string; last4: string | null; holder: string | null; look: CardLook | undefined; small?: boolean;
}) {
  const title = look?.bank ?? (name || "Your bank");
  const product = name && name !== title ? name : null;
  const label = [title, product, look?.network, last4 && `ending ${last4}`, holder && `name on card ${holder}`].filter(Boolean).join(", ");
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}
      style={[s.face, { backgroundColor: look?.ground ?? "#0c4634", borderRadius: small ? 12 : 18, padding: small ? 11 : 16 }]}>
      <Guilloche color="#ffffff" opacity={0.14} style={s.lines} />
      <View style={s.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.text, { fontSize: small ? 14 : 18, fontWeight: "700" }]} numberOfLines={1}>{title}</Text>
          {product ? <Text style={[s.text, { fontSize: small ? 11 : 12 }]} numberOfLines={1}>{product}</Text> : null}
        </View>
        <Feather name="wifi" size={small ? 14 : 18} color="#ffffff" style={{ transform: [{ rotate: "90deg" }] }} />
      </View>
      <View style={[s.chip, small ? { width: 26, height: 19 } : { width: 36, height: 27 }]} />
      <View>
        <Text style={[s.text, s.digits, { fontSize: small ? 12 : 16 }]} numberOfLines={1}>{small ? "" : "•••• •••• "}•••• {last4 || "••••"}</Text>
        <View style={[s.row, { alignItems: "baseline", marginTop: small ? 0 : 3 }]}>
          <Text style={[s.text, { flex: 1, fontSize: small ? 12 : 14 }]} numberOfLines={1}>{holder ?? ""}</Text>
          {look?.network ? <Text style={[s.text, { fontSize: small ? 12 : 16, fontWeight: "700" }]}>{look.network}</Text> : null}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  face: { width: "100%", maxWidth: 340, aspectRatio: 1.586, justifyContent: "space-between", overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  lines: { position: "absolute", left: 0, right: 0, top: "22%", height: "62%" },
  row: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  text: { color: "#ffffff" },
  digits: { letterSpacing: 1.5, fontVariant: ["tabular-nums"] },
  chip: { backgroundColor: "#d9bd83", borderWidth: 1, borderColor: "#8c6a2c", borderRadius: 5 },
});
