// "Intaglio", the same design as the website (see DESIGN.md): the inks of a cheque or banknote.
// Cool green-white paper, deep engraving green, a seal red for money going out, and brass used
// only for engraved line work. Keep these values in step with src/app/globals.css.
export const colors = {
  bg: "#f3f6f4", // paper
  card: "#ffffff",
  cardAlt: "#e8eeea",
  ink: "#10261f",
  inkSoft: "#56685f",
  inkFaint: "#66776e",
  border: "#dbe3de",
  borderStrong: "#ccd6d0",
  hover: "#edf2ef",
  green: "#0d6e55", // brand, and money coming in when it is text
  greenSoft: "#e3efe9",
  red: "#b23a2e", // seal red: money going out
  redSoft: "#f8e9e6",
  blue: "#2f6f9e",
  yellow: "#a87a2f",
  purple: "#6b5b95",
  white: "#ffffff",
  overlay: "rgba(16,38,31,0.45)",
  /** Engraving green: the one dark ground, for the balance panel. */
  deep: "#0b3d31",
  deepInk: "#e9f3ee",
  /** Brass: engraved line work only, never text or fills. */
  brass: "#a87a2f",
  /** Chart marks for money in and out, checked for colour-blind readers (src/lib/chart-colors.ts). */
  flowIn: "#16a374",
  flowOut: "#a8322a",
};

// 8px base radius, like the website.
export const radius = { sm: 5, md: 8, lg: 11, xl: 14, pill: 999 };
export const space = (n: number) => n * 4;

/** The website's typefaces. Each weight is its own family, so set the family and never a weight with it. */
export const fonts = {
  regular: "IBMPlexSans_400Regular",
  medium: "IBMPlexSans_500Medium",
  semibold: "IBMPlexSans_600SemiBold",
  bold: "IBMPlexSans_700Bold",
  /** Source Serif 4: page titles and the headline balance only. */
  display: "SourceSerif4_600SemiBold",
};

// The validated series colours from the website, in the same order, then a neutral for "other".
export const chartColors = ["#1baf7a", "#eb6834", "#2a78d6", "#eda100", "#6250d6", "#e87ba4", "#98a39d"];
