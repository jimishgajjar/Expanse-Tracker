import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { colors } from "@/lib/theme";

/** A smooth lime line for the deep green panel, ending in a dot at the latest value. */
export function Sparkline({ values, height = 64, color = colors.lime }: { values: number[]; height?: number; color?: string }) {
  const [width, setWidth] = useState(0);
  const min = Math.min(0, ...values), range = Math.max(0, ...values) - min || 1;
  const at = values.map((v, i) => [2 + (i / (values.length - 1)) * (width - 14), height - 8 - ((v - min) / range) * (height - 16)] as const);
  const line = at.map(([x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const [px, py] = at[i - 1], mid = (px + x) / 2;
    return `C${mid} ${py} ${mid} ${y} ${x} ${y}`;
  }).join("");
  const [x, y] = at[at.length - 1] ?? [0, 0];
  return (
    <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {width > 20 && values.length > 1 ? (
        <Svg width={width} height={height}>
          <Path d={`${line}V${height}H2Z`} fill={color} fillOpacity={0.09} />
          <Path d={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={x} cy={y} r={9} fill={color} fillOpacity={0.25} />
          <Circle cx={x} cy={y} r={5} fill={color} />
        </Svg>
      ) : null}
    </View>
  );
}
