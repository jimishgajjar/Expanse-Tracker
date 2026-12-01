import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Feather } from "@expo/vector-icons";
import type { CardLook } from "@/lib/types";

// The same engraved band as the website's cards: interleaved sine lines.
const W = 600, H = 160;
const LINES = Array.from({ length: 10 }, (_, i) => {
  const phase = (i / 10) * Math.PI * 2;
  let d = "";
  for (let x = 0; x <= W; x += 12) {
    const t = (x / 220) * Math.PI * 2;
    const y = 80 + 34 * Math.sin(t + phase) + 12 * Math.sin(t * 2.5 - phase * 2);
    d += `${x === 0 ? "M" : "L"}${x} ${y.toFixed(1)}`;
  }
  return d;
});

/** A credit card drawn like the one in your wallet. Never holds more than the last 4 digits. */
export function CardFace({ name, last4, holder, look, small = false }: {
  name: string; last4: string | null; holder: string | null; look: CardLook | undefined; small?: boolean;
}) {
  const title = look?.bank ?? (name || "Your bank");
  const product = name && name !== title ? name : null;
  const label = [title, product, look?.network, last4 && `ending ${last4}`, holder && `name on card ${holder}`].filter(Boolean).join(", ");
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}
      style={[s.face, { backgroundColor: look?.ground ?? "#0b3d31", borderRadius: small ? 10 : 14, padding: small ? 11 : 16 }]}>
      <Svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={s.lines}>
        {LINES.map((d) => <Path key={d} d={d} fill="none" stroke="#ffffff" strokeOpacity={0.14} strokeWidth={1.4} />)}
      </Svg>
      <View style={s.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.text, { fontSize: small ? 14 : 18, fontWeight: "700" }]} numberOfLines={1}>{title}</Text>
          {product ? <Text style={[s.text, { fontSize: small ? 11 : 12 }]} numberOfLines={1}>{product}</Text> : null}
        </View>
        <Feather name="wifi" size={small ? 14 : 18} color="#ffffff" style={{ transform: [{ rotate: "90deg" }] }} />
      </View>
      <View style={[s.chip, small ? { width: 26, height: 19 } : { width: 36, height: 27 }]} />
      <View>
        <Text style={[s.text, s.digits, { fontSize: small ? 12 : 16 }]} numberOfLines={1}>•••• •••• •••• {last4 || "••••"}</Text>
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
