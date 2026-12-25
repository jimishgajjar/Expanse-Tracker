import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "./text";
import { Button, IconButton } from "./ui";
import { bindApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { attachPhoto, CameraBlocked, photoUri, pickPhoto, removePhoto, savedPhoto, type Photo, type SavedPhoto } from "@/lib/receipts";
import { colors, kit, radius } from "@/lib/theme";

const message = (e: unknown) => (e instanceof Error ? e.message : "Couldn't finish that. Try again.");

function PickButtons({ onPhoto, busy }: { onPhoto: (photo: Photo) => void | Promise<void>; busy: boolean }) {
  const [working, setWorking] = useState(false), [error, setError] = useState<string | null>(null);
  async function pick(from: "camera" | "library") {
    if (working) return;
    setWorking(true);
    setError(null);
    try {
      const photo = await useAuth.getState().duringPicker(() => pickPhoto(from));
      if (photo) await onPhoto(photo);
    } catch (e) {
      if (e instanceof CameraBlocked && Platform.OS !== "web") Alert.alert("Camera is off", e.message, [{ text: "Not now", style: "cancel" }, { text: "Open settings", onPress: e.openSettings }]);
      else setError(message(e));
    } finally { setWorking(false); }
  }
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button small kind="soft" icon="camera" title="Take photo" style={{ flex: 1 }} onPress={() => void pick("camera")} disabled={working || busy} />
        <Button small kind="soft" icon="image" title="Choose photo" style={{ flex: 1 }} onPress={() => void pick("library")} disabled={working || busy} />
      </View>
      {working || busy ? <ActivityIndicator color={colors.green} accessibilityLabel="Working on the photo" /> : null}
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    </View>
  );
}

function Preview({ uri, onRemove, removeLabel, disabled }: { uri: string; onRemove?: () => void; removeLabel: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={s.row}>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel="Open receipt photo" onPress={() => setOpen(true)}>
        <Image source={{ uri }} style={s.thumb} contentFit="cover" />
      </Pressable>
      <Text style={s.hint}>Tap the photo to see it full size.</Text>
      {onRemove ? <IconButton icon="trash-2" label={removeLabel} color={colors.red} disabled={disabled} onPress={onRemove} /> : null}
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={s.full}>
          <View style={{ alignItems: "flex-end", padding: 12 }}><IconButton icon="x" label="Close photo" onPress={() => setOpen(false)} /></View>
          <Image source={{ uri }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel="Receipt photo" />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

/** For an entry not saved yet: the photo waits on this screen and is sent right after the entry. */
export function NewReceipt({ photo, onChange, busy }: { photo: Photo | null; onChange: (photo: Photo | null) => void; busy: boolean }) {
  return (
    <View>
      <Text style={s.label}>Receipt</Text>
      {photo ? <Preview uri={photo.uri} removeLabel="Remove photo" disabled={busy} onRemove={() => onChange(null)} /> : <PickButtons onPhoto={onChange} busy={busy} />}
    </View>
  );
}

/** For a saved entry: every change here is saved straight away. */
export function SavedReceipt({ entry }: { entry: string }) {
  const api = useRef(bindApi()).current;
  const [state, setState] = useState<{ info: SavedPhoto; uri: string } | null | undefined>(undefined);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const info = await savedPhoto(api, entry);
        const uri = info ? await photoUri(api, entry, info.id) : "";
        if (live) { setState(info ? { info, uri } : null); setError(null); }
      } catch (e) { if (live) setError(message(e)); }
    })();
    return () => { live = false; };
  }, [api, entry, tries]);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await task(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  }
  const remove = (info: SavedPhoto) => {
    const go = () => void run(async () => { await removePhoto(api, entry, info.id); setState(null); });
    if (Platform.OS === "web") return go();
    Alert.alert("Remove this receipt?", "The photo is deleted from this entry.", [{ text: "Keep", style: "cancel" }, { text: "Remove", style: "destructive", onPress: go }]);
  };
  return (
    <View>
      <Text style={s.label}>Receipt</Text>
      {state === undefined ? (error ? null : <ActivityIndicator color={colors.green} accessibilityLabel="Loading receipt" />)
        : state ? <Preview uri={state.uri} removeLabel="Remove receipt" disabled={busy} onRemove={() => remove(state.info)} />
        : <PickButtons busy={busy} onPhoto={(photo) => run(async () => { const info = await attachPhoto(api, entry, photo); setState({ info, uri: photo.uri }); })} />}
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
      {error && state === undefined ? <Button small kind="soft" title="Try again" onPress={() => { setError(null); setTries((n) => n + 1); }} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  label: kit.label,
  row: { flexDirection: "row", alignItems: "center", gap: 14, padding: 12, borderRadius: radius.md, backgroundColor: colors.card },
  thumb: { width: 60, height: 76, borderRadius: 10, backgroundColor: colors.bg },
  hint: { flex: 1, color: colors.inkSoft, fontSize: 13, lineHeight: 19 },
  error: { color: colors.red, fontSize: 14, marginTop: 8 },
  full: { flex: 1, backgroundColor: colors.bg },
});
