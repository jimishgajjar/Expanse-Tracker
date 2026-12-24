import { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { colors } from "@/lib/theme";

/* The website's money map as a picture (src/components/money-stream.tsx): income arrives as one band
   and parts into streams. Locked, the same streams are pulled tight through a lock. */
const STREAMS = [
  { height: 44, open: 34, fill: colors.deepInk, opacity: 0.15 },
  { height: 70, open: 128, fill: colors.flowIn, opacity: 0.8 },
  { height: 30, open: 262, fill: colors.deepInk, opacity: 0.55 },
  { height: 56, open: 356, fill: colors.lime, opacity: 1 },
  { height: 26, open: 492, fill: colors.flowIn, opacity: 0.45 },
].map((s, i, all) => ({ ...s, start: all.slice(0, i).reduce((y, p) => y + p.height, 187) }));
const WAIST = 0.16;

type End = { x: number; y: number; h: number };
function band(a: End, b: End) {
  const mid = (a.x + b.x) / 2;
  return `M${a.x} ${a.y}C${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}v${b.h}C${mid} ${b.y + b.h} ${mid} ${a.y + a.h} ${a.x} ${a.y + a.h}Z`;
}

/** Fills its parent. The streams run in from the left once; with reduced motion they are simply there. */
export function MoneyStream({ locked = false, style }: { locked?: boolean; style?: StyleProp<ViewStyle> }) {
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const shown = useSharedValue(still ? 1 : 0);
  useEffect(() => { shown.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) })); }, [shown]);
  const reveal = useAnimatedStyle(() => ({ width: shown.value * width }));
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ height: "100%", overflow: "hidden" }, reveal]}>
        <Svg width={width} height="100%" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice">
          {STREAMS.map(({ height: h, open, start, fill, opacity }) => {
            const waist = { x: 400, y: 300 + (start - 300) * WAIST, h: h * WAIST };
            const d = locked
              ? band({ x: -10, y: 200 + open * 0.6, h }, waist) + band(waist, { x: 810, y: open, h })
              : band({ x: -10, y: start, h }, { x: 810, y: open, h });
            return <Path key={open} d={d} fill={fill} fillOpacity={opacity} />;
          })}
          {locked ? (
            <G>
              <Circle cx="400" cy="300" r="74" fill={colors.deep} />
              <Circle cx="400" cy="300" r="60" fill={colors.lime} />
              <Path d="M385 294v-11a15 15 0 0 1 30 0v11" fill="none" stroke={colors.limeInk} strokeWidth="6" strokeLinecap="round" />
              <Rect x="376" y="294" width="48" height="35" rx="8" fill={colors.limeInk} />
            </G>
          ) : null}
        </Svg>
      </Animated.View>
    </View>
  );
}
