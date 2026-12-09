import { useState } from "react";
import { BrandMark } from "@/components/brand";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Text, TextInput } from "@/components/text";
import { Link, Redirect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { ApiError } from "@/lib/api";
import { Loading } from "@/components/ui";
import { colors, radius } from "@/lib/theme";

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
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={s.body}
      >
        <BrandMark size={56} color={colors.green} />
        <Text style={s.title}>Expense Tracker</Text>
        <Text style={s.sub}>Sign in to your account</Text>

        <View style={{ height: 28 }} />

        <Text style={s.label}>Email</Text>
        <TextInput
          style={s.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          inputMode="email"
          placeholder="you@example.com"
          placeholderTextColor={colors.inkFaint}
        />

        <View style={{ height: 14 }} />

        <Text style={s.label}>Password</Text>
        <TextInput
          style={s.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="••••••••"
          placeholderTextColor={colors.inkFaint}
          onSubmitEditing={submit}
          returnKeyType="go"
        />

        {needCode && (
          <>
            <View style={{ height: 14 }} />
            <Text style={s.label}>Code from your authenticator app</Text>
            <TextInput
              style={s.input}
              value={code}
              onChangeText={setCode}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              placeholder="123456 or a recovery code"
              placeholderTextColor={colors.inkFaint}
              onSubmitEditing={submit}
              returnKeyType="go"
            />
          </>
        )}

        {error ? <Text style={s.error}>{error}</Text> : null}

        <Pressable style={[s.button, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Sign in</Text>}
        </Pressable>

        <Link href="/forgot" style={s.forgot}>
          Forgot password?
        </Link>

        <View style={s.footer}>
          <Text style={s.footerText}>New here? </Text>
          <Link href="/signup" replace style={s.footerLink}>
            Create an account
          </Link>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, justifyContent: "center", paddingHorizontal: 24 },
  logo: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  logoText: { color: "#fff", fontSize: 26, fontWeight: "800" },
  title: { fontSize: 26, color: colors.ink, letterSpacing: -0.4, fontFamily: "SourceSerif4_600SemiBold" },
  sub: { fontSize: 15, color: colors.inkSoft, marginTop: 4 },
  label: { fontSize: 13, fontWeight: "600", color: colors.inkSoft, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.card,
  },
  error: { color: colors.red, marginTop: 14, fontSize: 14 },
  button: {
    backgroundColor: colors.green,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 22,
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 22 },
  footerText: { color: colors.inkSoft, fontSize: 14 },
  footerLink: { color: colors.green, fontSize: 14, fontWeight: "600" },
  forgot: { color: colors.inkSoft, fontSize: 14, textAlign: "center", marginTop: 16 },
});
