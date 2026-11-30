"use server";

import { aiAvailable, readReceipt, writeLetter, type ImageType } from "./ai";
import { getCategories, getSettings } from "./queries";
import { getCurrentUser } from "./session";
import { getActiveRole } from "./workspace";
import { canEditSharedLedger } from "./household-access";
import { rateLimit, retryMessage } from "./rate-limit";
import { loadMoneyDate } from "./money-date";
import { draftLetter } from "./money-letter";

const TYPES = new Set<ImageType>(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 1024 * 1024; // the browser shrinks photos first; see quick-capture.tsx

export type ReceiptFill = { amount: string; note: string; date: string; categoryId: string | null; currencyNote: string | null };

export async function receiptReadingAvailable(): Promise<boolean> {
  return aiAvailable();
}

/** Read a receipt photo into form values. Nothing is saved; the person checks and presses Save. */
export async function readReceiptPhoto(form: FormData): Promise<{ ok: true; fill: ReceiptFill } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user || !canEditSharedLedger(await getActiveRole())) return { ok: false, error: "You can't add entries to this tracker." };
  if (!aiAvailable()) return { ok: false, error: "Receipt reading isn't set up on this server." };
  const file = form.get("photo");
  if (!(file instanceof File)) return { ok: false, error: "Choose a photo first." };
  if (!TYPES.has(file.type as ImageType)) return { ok: false, error: "This photo format can't be read here. Take a screenshot of the photo and use that instead." };
  if (file.size > MAX_BYTES) return { ok: false, error: "That photo is too large to read. Try a closer, smaller photo." };
  const limited = await rateLimit(`receipt:${user.id}`, 30, 60 * 60 * 1000);
  if (!limited.ok) return { ok: false, error: retryMessage(limited.retryAfterSec) };
  try {
    const categories = (await getCategories()).filter((c) => c.kind === "expense");
    const r = await readReceipt(Buffer.from(await file.arrayBuffer()).toString("base64"), file.type as ImageType, categories.map((c) => c.name));
    const category = categories.find((c) => c.name.toLowerCase() === (r.category ?? "").toLowerCase());
    return {
      ok: true,
      fill: {
        amount: r.total != null && r.total > 0 ? r.total.toFixed(2) : "",
        note: (r.note || r.merchant).slice(0, 120),
        date: r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : "",
        categoryId: category?.id ?? null,
        currencyNote: r.currency,
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The receipt couldn't be read." };
  }
}

/** The monthly letter: Claude when configured, otherwise a plainly generated one from the same facts. */
export async function monthlyLetter(month: string): Promise<{ ok: true; text: string; byAi: boolean } | { ok: false; error: string }> {
  const data = await loadMoneyDate(month);
  if (!data) return { ok: false, error: "You're not signed in." };
  const settings = await getSettings();
  const fmt = new Intl.NumberFormat(settings.locale || "en-CA", { style: "currency", currency: settings.currencyCode || "CAD" });
  const plain = draftLetter(data, (n) => fmt.format(n));
  if (!aiAvailable()) return { ok: true, text: plain.text, byAi: false };
  const user = await getCurrentUser();
  const limited = await rateLimit(`letter:${user?.id ?? "anon"}`, 10, 60 * 60 * 1000);
  if (!limited.ok) return { ok: true, text: plain.text, byAi: false };
  try {
    return { ok: true, text: await writeLetter(plain.facts), byAi: true };
  } catch {
    return { ok: true, text: plain.text, byAi: false };
  }
}
