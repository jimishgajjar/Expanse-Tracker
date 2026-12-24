import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/text";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { bindApi } from "@/lib/api";
import { AuthField, AuthScreen } from "@/components/auth-screen";
import { Button } from "@/components/ui";
import { colors } from "@/lib/theme";

export default function Forgot() {
  const api = bindApi();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit() {
    if (busy || !email.trim()) return;
    setBusy(true);
    try {
      await api("/auth/forgot", { method: "POST", body: { email: email.trim() } });
    } catch {
      /* always show the same result */
    } finally {
      setBusy(false);
      setSent(true);
    }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace("/login"));
  return (
    <AuthScreen title={sent ? "Check your email" : "Reset password"} sub={sent ? undefined : "Enter your email and we'll send a reset link."} onBack={back}>
      {sent ? (
        <>
          <View style={{ flexDirection: "row", gap: 12, backgroundColor: colors.greenSoft, borderRadius: 18, padding: 16 }}>
            <Feather name="mail" size={22} color={colors.mintInk} />
            <Text style={{ flex: 1, fontSize: 15, color: colors.mintInk, lineHeight: 22 }}>
              If an account exists for {email.trim()}, a reset link is on its way. Open it on any device to set a new password.
            </Text>
          </View>
          <Button title="Back to sign in" onPress={back} />
        </>
      ) : (
        <>
          <AuthField label="Email address" icon="mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
            keyboardType="email-address" inputMode="email" autoComplete="email" placeholder="name@example.com" onSubmitEditing={submit} returnKeyType="send" />
          <Button title="Send reset link" onPress={submit} busy={busy} style={{ marginTop: 4 }} />
          <Button title="Back to sign in" kind="outline" onPress={back} />
        </>
      )}
    </AuthScreen>
  );
}
