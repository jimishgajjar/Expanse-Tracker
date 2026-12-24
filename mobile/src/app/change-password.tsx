import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/text";
import { Redirect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/store";
import { bindApi } from "@/lib/api";
import { Button, Loading, ScreenHeader } from "@/components/ui";
import { tapSuccess } from "@/lib/haptics";
import { colors, kit } from "@/lib/theme";

export default function ChangePassword() {
  const api = bindApi();
  const { token, ready } = useApp();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!ready) return <Loading />;
  if (!token) return <Redirect href="/login" />;

  async function save() {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await api("/auth/change-password", { method: "POST", body: { current, newPassword: next } });
      tapSuccess();
      setMsg({ ok: true, text: "Password updated." });
      setCurrent("");
      setNext("");
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't update." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <ScreenHeader title="Change password" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18 }} keyboardShouldPersistTaps="handled">
        <View>
          <Text style={s.label}>Current password</Text>
          <TextInput style={s.input} value={current} onChangeText={setCurrent} secureTextEntry placeholder="••••••••" placeholderTextColor={colors.inkFaint} />
        </View>
        <View>
          <Text style={s.label}>New password</Text>
          <TextInput style={s.input} value={next} onChangeText={setNext} secureTextEntry placeholder="At least 8 characters" placeholderTextColor={colors.inkFaint} />
        </View>
        {msg ? <Text style={{ color: msg.ok ? colors.green : colors.red, fontSize: 14 }}>{msg.text}</Text> : null}
        <Button title="Update password" onPress={save} busy={busy} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  label: kit.label,
  input: kit.input,
});
