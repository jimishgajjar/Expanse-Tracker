import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/text";
import { Link, Redirect, useRouter } from "expo-router";
import { useApp } from "@/lib/store";
import { ApiError } from "@/lib/api";
import { AuthError, AuthField, AuthScreen } from "@/components/auth-screen";
import { Button, Loading } from "@/components/ui";
import { colors } from "@/lib/theme";

export default function Login() {
  const { ready, token, signIn } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Shown after the server says this account uses two-step sign-in.
  const [needCode, setNeedCode] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready) return <Loading />;
  if (token) return <Redirect href="/home" />;

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password, needCode ? code.trim() : undefined);
      router.replace("/home");
    } catch (e) {
      if (e instanceof ApiError && e.code === "mfa_required") setNeedCode(true);
      setError(e instanceof Error ? e.message : "Sign in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Welcome back" sub="Sign in to see your money.">
      <AuthField label="Email address" icon="mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
        keyboardType="email-address" inputMode="email" autoComplete="email" textContentType="username" placeholder="name@example.com" />
      <AuthField label="Password" icon="lock" secret value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false}
        autoComplete="current-password" textContentType="password" placeholder="••••••••" onSubmitEditing={submit} returnKeyType="go" />
      {needCode ? (
        <AuthField label="Code from your authenticator app" icon="shield" value={code} onChangeText={setCode} autoFocus autoCapitalize="none" autoCorrect={false}
          textContentType="oneTimeCode" autoComplete="one-time-code" placeholder="123456 or a recovery code" onSubmitEditing={submit} returnKeyType="go" />
      ) : null}
      <AuthError>{error}</AuthError>
      <Button title="Sign in" onPress={submit} busy={busy} style={{ marginTop: 4 }} />
      <Link href="/forgot" style={{ alignSelf: "center", paddingVertical: 8 }}>
        <Text style={{ color: colors.green, fontSize: 15, fontWeight: "600" }}>Forgot password?</Text>
      </Link>
      <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap" }}>
        <Text style={{ color: colors.inkSoft, fontSize: 15 }}>Don&apos;t have an account? </Text>
        <Link href="/signup" replace><Text style={{ color: colors.green, fontSize: 15, fontWeight: "600" }}>Create an account</Text></Link>
      </View>
    </AuthScreen>
  );
}
