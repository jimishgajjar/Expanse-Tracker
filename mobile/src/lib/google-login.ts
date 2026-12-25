import { CryptoDigestAlgorithm, digestStringAsync, getRandomBytes } from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { apiBase } from "./api";

/** A finished Google step: the one-time code from the website, and the secret that makes it ours. */
export type GoogleCode = { code: string; verifier: string };

const PROBLEMS: Record<string, string> = {
  "google-expired": "That Google sign-in took too long. Try again.",
  "google-email": "Google sign-in works with Gmail and Google Workspace addresses. Use your email and password instead.",
  "google-confirm": "An account with this email exists, but the email was never confirmed. Sign in with your password and confirm it first.",
  "google-other": "This account is already joined to a different Google account. Use that one, or your password.",
};

/** Opens Google in the phone's own browser. Null when the person closed it. The app never sees the Google password. */
export async function openGoogle(): Promise<GoogleCode | null> {
  const verifier = [...getRandomBytes(32)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const challenge = await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier);
  const back = Linking.createURL("login");
  const start = new URL("/api/auth/google", apiBase());
  const res = await WebBrowser.openAuthSessionAsync(`${start.href}?${new URLSearchParams({ app: challenge, return: back })}`, back);
  if (res.type !== "success") return null;
  const answer = Linking.parse(res.url).queryParams ?? {};
  if (typeof answer.code === "string") return { code: answer.code, verifier };
  if (answer.problem === "google-cancelled") return null;
  throw Error(PROBLEMS[String(answer.problem)] ?? "Google didn't answer. Try again in a minute.");
}
