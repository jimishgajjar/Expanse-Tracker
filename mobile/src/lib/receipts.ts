import { Linking, Platform } from "react-native";
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { bindApi } from "./api";

export type Photo = { uri: string; jpeg: string };
export type SavedPhoto = { id: string; bytes: number };
type Api = ReturnType<typeof bindApi>;
const LONG_SIDE = 2000;

export class CameraBlocked extends Error {
  constructor(readonly openSettings: () => void) { super("Camera access is off for this app. Turn it on in your phone's settings, or choose a photo instead."); }
}

/** Take or choose one photo and shrink it on the phone. Null when the person backs out. */
export async function pickPhoto(from: "camera" | "library"): Promise<Photo | null> {
  if (from === "camera") {
    const access = await requestCameraPermissionsAsync();
    if (!access.granted) throw new CameraBlocked(() => void Linking.openSettings());
  }
  const result = await (from === "camera" ? launchCameraAsync : launchImageLibraryAsync)({ mediaTypes: ["images"], quality: 1 });
  const picked = result.canceled ? null : result.assets[0];
  if (!picked) return null;
  // Turns every format, iPhone HEIC included, into the JPEG the server accepts.
  const work = ImageManipulator.manipulate(picked.uri);
  if (Math.max(picked.width, picked.height) > LONG_SIDE) work.resize(picked.width >= picked.height ? { width: LONG_SIDE } : { height: LONG_SIDE });
  const saved = await (await work.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true });
  if (!saved.base64) throw Error("That photo could not be read. Try another one.");
  const jpeg = saved.base64.replace(/^data:[^,]*,/, "");
  return { uri: Platform.OS === "web" ? "data:image/jpeg;base64," + jpeg : saved.uri, jpeg };
}

const path = (entry: string, file?: string) => "/receipts/" + encodeURIComponent(entry) + (file ? "?file=" + encodeURIComponent(file) : "");
export const attachPhoto = async (api: Api, entry: string, photo: Photo) => (await api<{ receipt: SavedPhoto }>(path(entry), { method: "POST", body: { jpeg: photo.jpeg } })).receipt;
export const savedPhoto = async (api: Api, entry: string) => (await api<{ receipt: SavedPhoto | null }>(path(entry))).receipt;
export const photoUri = async (api: Api, entry: string, file: string) => "data:image/jpeg;base64," + (await api<{ jpeg: string }>(path(entry, file))).jpeg;
export const removePhoto = (api: Api, entry: string, file: string) => api(path(entry, file), { method: "DELETE" });
