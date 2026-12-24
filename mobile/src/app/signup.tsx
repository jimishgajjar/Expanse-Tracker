import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/text";
import { Link, Redirect, useRouter } from "expo-router";
import { useApp } from "@/lib/store";
import { AuthError, AuthField, AuthScreen } from "@/components/auth-screen";
import { Button, Loading } from "@/components/ui";
import { colors } from "@/lib/theme";

export default function Signup() {
  const { ready, token, signUp } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready) return <Loading />;
  if (token) return <Redirect href="/home" />;

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signUp(email.trim(), password, name.trim());
      router.replace("/home");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign up failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Create your account" sub="Start tracking in seconds.">
      <AuthField label="Name" icon="user" value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" autoComplete="name" textContentType="name" />
      <AuthField label="Email address" icon="mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
        keyboardType="email-address" inputMode="email" autoComplete="email" textContentType="username" placeholder="name@example.com" />
      <AuthField label="Password" icon="lock" secret value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false}
        autoComplete="new-password" textContentType="newPassword" placeholder="At least 8 characters" onSubmitEditing={submit} returnKeyType="go" />
      <AuthError>{error}</AuthError>
      <Button title="Create account" onPress={submit} busy={busy} style={{ marginTop: 4 }} />
      <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap", paddingVertical: 8 }}>
        <Text style={{ color: colors.inkSoft, fontSize: 15 }}>Already have an account? </Text>
        <Link href="/login" replace><Text style={{ color: colors.green, fontSize: 15, fontWeight: "600" }}>Sign in</Text></Link>
      </View>
    </AuthScreen>
  );
}
