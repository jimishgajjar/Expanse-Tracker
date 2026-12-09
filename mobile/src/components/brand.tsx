import Svg, { Circle, Path } from "react-native-svg";
import { View, type StyleProp, type ViewStyle } from "react-native";

/** The mark: a seal with the double rule a bookkeeper draws under a final total. Same as the website's. */
export function BrandMark({ size = 32, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Circle cx="16" cy="16" r="14.25" fill="none" stroke={color} strokeWidth="1.5" />
      <Circle cx="16" cy="16" r="11" fill="none" stroke={color} strokeWidth="0.75" strokeDasharray="1.2 1.6" opacity={0.7} />
      <Path d="M9.5 13.5h13M9.5 17.5h13M9.5 20h13" stroke={color} strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

// Banknote-style engraving: interleaved sine bands, like the security border on a cheque.
const W = 600, H = 160;
function band(lines: number, amp: number, wave: number) {
  return Array.from({ length: lines }, (_, i) => {
    const phase = (i / lines) * Math.PI * 2;
    let d = "";
    for (let x = 0; x <= W; x += 10) {
      const t = (x / wave) * Math.PI * 2;
      const y = 80 + amp * Math.sin(t + phase) + amp * 0.35 * Math.sin(t * 2.5 - phase * 2);
      d += `${x === 0 ? "M" : "L"}${x} ${y.toFixed(1)}`;
    }
    return d;
  });
}
const LINES = [...band(10, 34, 220), ...band(6, 14, 90)];

/** The engraved band. Used on the balance panel and on card faces, and nowhere else. */
export function Guilloche({ color, opacity = 0.5, style }: { color: string; opacity?: number; style?: StyleProp<ViewStyle> }) {
  // The band fills the box it is given, whatever that box's shape.
  return (
    <View style={style} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {LINES.map((d) => <Path key={d} d={d} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={1.2} />)}
      </Svg>
    </View>
  );
}
