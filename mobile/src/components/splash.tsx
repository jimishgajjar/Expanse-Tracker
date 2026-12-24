import { StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { BrandMark } from "@/components/brand";
import { Text } from "@/components/text";
import { colors, fonts } from "@/lib/theme";

/** Shown while sign-in is checked. Same green and mark as the native splash, for a seamless hand-off. */
export function Splash() {
  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <BrandMark size={88} color={colors.deepInk} />
      <Text style={styles.name}>Expense Tracker</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFill, backgroundColor: colors.deep, alignItems: "center", justifyContent: "center", gap: 20, zIndex: 100 },
  name: { fontFamily: fonts.display, fontSize: 20, color: colors.deepInk, letterSpacing: -0.3 },
});
