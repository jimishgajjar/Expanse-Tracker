import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/text";
import { Link, Redirect, useRouter } from "expo-router";
import { useApp } from "@/lib/store";
import { AuthError, AuthField, AuthScreen } from "@/components/auth-screen";
import { Button, Loading } from "@/components/ui";
import { colors } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { GoogleButton } from "@/components/google-button";

export default function Signup() {
  const { ready, token, signUp } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The account opens once the link in the email is used.
  const [confirm, setConfirm] = useState(false);

  const signInWithGoogle = useAuth((s) => s.signInWithGoogle);
  const [googleBusy, setGoogleBusy] = useState(false);

  if (!ready) return <Loading />;
  if (token) return <Redirect href="/home" />;

  async function google() {
    if (busy || googleBusy) return;
    setGoogleBusy(true);
    setError(null);
    try { if (await signInWithGoogle()) router.replace("/home"); }
    catch (e) {
      // An existing account with two-step sign-in finishes on the sign-in screen.
      if (useAuth.getState().googleCode) router.replace("/login");
      else setError(e instanceof Error ? e.message : "Google sign-in failed.");
    } finally { setGoogleBusy(false); }
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (await signUp(email.trim(), password, name.trim())) router.replace("/home");
      else setConfirm(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign up failed.");
    } finally {
      setBusy(false);
    }
  }

  if (confirm) return (
    <AuthScreen title="Check your email" sub={`We sent a link to ${email.trim()}. Open it to confirm your email, then sign in here with the password you just chose.`}>
      <Text style={{ color: colors.inkSoft, fontSize: 15, lineHeight: 22 }}>Nothing after a few minutes? Look in your spam folder, or sign in and we&apos;ll send a new link.</Text>
      <Button title="Go to sign in" onPress={() => router.replace("/login")} />
    </AuthScreen>
  );

  return (
    <AuthScreen title="Create your account" sub="Start tracking in seconds.">
      <GoogleButton onPress={() => void google()} busy={googleBusy} disabled={busy} />
      <AuthField label="Name" icon="user" value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" autoComplete="name" textContentType="name" />
      <AuthField label="Email address" icon="mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
        keyboardType="email-address" inputMode="email" autoComplete="email" textContentType="username" placeholder="name@example.com" />
      <AuthField label="Password" icon="lock" secret value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false}
        autoComplete="new-password" textContentType="newPassword" placeholder="At least 8, not a common one" onSubmitEditing={submit} returnKeyType="go" />
      <AuthError>{error}</AuthError>
      <Button title="Create account" onPress={submit} busy={busy} style={{ marginTop: 4 }} />
      <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap", paddingVertical: 8 }}>
        <Text style={{ color: colors.inkSoft, fontSize: 15 }}>Already have an account? </Text>
        <Link href="/login" replace><Text style={{ color: colors.green, fontSize: 15, fontWeight: "600" }}>Sign in</Text></Link>
      </View>
    </AuthScreen>
  );
}
