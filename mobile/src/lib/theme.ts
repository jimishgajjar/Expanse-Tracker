import { Appearance, type TextStyle, type ViewStyle } from "react-native";

// "Fresh ledger", the same design as the website (see DESIGN.md). Keep these values in step with
// src/app/globals.css. Styles are built once, so the app takes the phone's light or dark setting
// when it opens and keeps it until it is opened again.
const light = {
  bg: "#f1f5f2",
  card: "#ffffff",
  cardAlt: "#e8eeea",
  /** Panels have no outline in light; dark keeps one because the surfaces are close in tone. */
  cardEdge: "#ffffff",
  ink: "#10261f",
  inkSoft: "#56685f",
  inkFaint: "#62746b",
  border: "#e2e9e5",
  borderStrong: "#cdd8d1",
  hover: "#e8eeea",
  green: "#0d6e55", // brand, and money coming in when it is text
  greenSoft: "#ddf0e5", // mint: the chosen item, the Kept tile
  mintInk: "#0c4634",
  red: "#b23a2e", // money going out, and warnings
  redSoft: "#f8e9e6",
  blue: "#2f6f9e",
  yellow: "#8a6116",
  /** Text and icons on a filled green, red or ink control. */
  onAccent: "#ffffff",
  overlay: "rgba(16,38,31,0.45)",
  /** The one dark ground: balance panels, sign-in, the opening screen. */
  deep: "#0c4634",
  deepInk: "#e9f3ee",
  /** Lime is only ever a fill or a line, never text on a light ground. One lime control per area: Add. */
  lime: "#c9f27b",
  limeInk: "#1b3a0a",
  /** Chart marks for money in and out, checked for colour-blind readers (src/lib/chart-colors.ts). */
  flowIn: "#16a374",
  flowOut: "#a8322a",
};
const dark: typeof light = {
  bg: "#0a1512",
  card: "#0f1f1a",
  cardAlt: "#15271f",
  cardEdge: "#22352d",
  ink: "#e4eee8",
  inkSoft: "#96aaa0",
  inkFaint: "#8a9e94",
  border: "#22352d",
  borderStrong: "#2c4338",
  hover: "#1a2f26",
  green: "#4fbf98",
  greenSoft: "#14382b",
  mintInk: "#a9e4c8",
  red: "#ef8a7d",
  redSoft: "#3a1f1b",
  blue: "#7db4dc",
  yellow: "#e2b562",
  onAccent: "#062019",
  overlay: "rgba(0,0,0,0.6)",
  deep: "#0f4636",
  deepInk: "#e9f3ee",
  lime: "#c9f27b",
  limeInk: "#1b3a0a",
  flowIn: "#1ea97b",
  flowOut: "#b5423a",
};

export const isDark = Appearance.getColorScheme() === "dark";
export const colors = isDark ? dark : light;
// Keeps the phone's own parts (date picker, alerts, keyboard) on the same side as our colours.
// The web preview has no such setting.
Appearance.setColorScheme?.(isDark ? "dark" : "light");

export const radius = { sm: 10, md: 12, lg: 20, xl: 28, pill: 999 };
export const space = (n: number) => n * 4;

/** Figtree for everything. Each weight is its own family, so set the family and never a weight with it. */
export const fonts = {
  regular: "Figtree_400Regular",
  medium: "Figtree_500Medium",
  semibold: "Figtree_600SemiBold",
  bold: "Figtree_700Bold",
  /** Page titles and headline figures. */
  display: "Figtree_600SemiBold",
};

// The validated series colours from the website, in the same order, then a neutral for "other".
export const chartColors = isDark
  ? ["#199e70", "#d95926", "#3987e5", "#c98500", "#9085e9", "#d55181", "#7d9087"]
  : ["#1baf7a", "#eb6834", "#2a78d6", "#eda100", "#6250d6", "#e87ba4", "#98a39d"];

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const seen = new Map<string, string>();
/** A person's own category, tag or account colour, moved toward the ink until it can be read as text on its tint. */
export function readable(hex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return colors.ink;
  const known = seen.get(hex);
  if (known) return known;
  const base = parts(hex), card = parts(colors.card), ink = parts(colors.ink);
  const ground = luminance(card.map((v, i) => v + (base[i] - v) * 0.14));
  let out = base;
  for (let step = 0; step <= 10; step++) {
    out = base.map((v, i) => Math.round(v + (ink[i] - v) * (step / 10)));
    const l = luminance(out);
    if ((Math.max(l, ground) + 0.05) / (Math.min(l, ground) + 0.05) >= 4.5) break;
  }
  const result = `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  seen.set(hex, result);
  return result;
}
/** The soft ground behind an icon or a chosen chip. */
export const tint = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}24` : colors.cardAlt);

/** Shapes every screen shares, so a field or a heading looks the same wherever it is. */
export const kit = {
  pageTitle: { fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.9, color: colors.ink } as TextStyle,
  section: { fontSize: 17, fontWeight: "600", letterSpacing: -0.2, color: colors.ink } as TextStyle,
  label: { fontSize: 14, fontWeight: "500", color: colors.ink, marginBottom: 8 } as TextStyle,
  input: {
    borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 50, paddingVertical: 12,
    fontSize: 16, color: colors.ink, backgroundColor: colors.card,
  } as TextStyle,
  divider: { borderTopWidth: 1, borderTopColor: colors.border } as ViewStyle,
};
