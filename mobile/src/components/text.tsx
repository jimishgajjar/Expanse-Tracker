import { createContext, use } from "react";
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput, type TextInputProps, type TextProps, type TextStyle } from "react-native";
import { fonts } from "@/lib/theme";

// Every screen imports Text and TextInput from here, not from react-native, so the whole app
// is set in the website's typeface. A custom font has one family per weight, so the weight a
// style asks for is turned into the matching family.
const OURS = new Set<string>(Object.values(fonts));
const InsideText = createContext(false);

function typeface(style: TextProps["style"], nested: boolean): TextStyle | null {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  // A family of ours was chosen by hand: only stop the system from faking a bold on top of it.
  if (flat.fontFamily) return OURS.has(flat.fontFamily) ? { fontWeight: "normal" } : null;
  // Text inside text with no weight of its own keeps its parent's face.
  if (nested && flat.fontWeight === undefined) return null;
  const weight = flat.fontWeight === "bold" ? 700 : Number(flat.fontWeight ?? 400) || 400;
  const fontFamily = weight >= 700 ? fonts.bold : weight >= 600 ? fonts.semibold : weight >= 500 ? fonts.medium : fonts.regular;
  return { fontFamily, fontWeight: "normal" };
}

export function Text({ style, ...props }: TextProps & { ref?: React.Ref<NativeText> }) {
  const nested = use(InsideText);
  return (
    <InsideText value>
      <NativeText {...props} style={[style, typeface(style, nested)]} />
    </InsideText>
  );
}

export function TextInput({ style, ...props }: TextInputProps & { ref?: React.Ref<NativeTextInput> }) {
  return <NativeTextInput {...props} style={[style, typeface(style, false)]} />;
}
