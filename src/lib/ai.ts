import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

/**
 * The two places the app asks Claude for help: reading a receipt photo, and writing the
 * monthly letter. Both are optional; without ANTHROPIC_API_KEY on the server they are off
 * and the app falls back to typing the receipt in and a plainly generated letter.
 */
const MODEL = "claude-opus-5-5";

export function aiAvailable(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  // Explicit key only: a server must never pick up a developer's local CLI login.
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

/** If Claude Opus 5.5 declines, the API retries on its fallback model inside the same call. */
const FALLBACK = { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };

const ReceiptSchema = z.object({
  merchant: z.string().describe("Store or company name as printed, e.g. a supermarket's name. Empty string if unreadable."),
  total: z.number().nullable().describe("The final amount paid including tax and tip, as a plain number. null if unreadable."),
  currency: z.string().nullable().describe("ISO 4217 code if shown or obvious from the receipt, e.g. USD or INR. null if unknown."),
  date: z.string().nullable().describe("Purchase date as YYYY-MM-DD. null if not printed."),
  category: z.string().nullable().describe("Exactly one name from the provided category list that best fits, or null if none fits."),
  note: z.string().describe("A short description for a ledger entry, at most 60 characters, e.g. 'Supermarket groceries'."),
});
export type ReceiptReading = z.infer<typeof ReceiptSchema>;

export type ImageType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

export async function readReceipt(imageBase64: string, mediaType: ImageType, categoryNames: string[]): Promise<ReceiptReading> {
  const response = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(ReceiptSchema) },
    system: "You read receipts for a household expense tracker. Report only what is printed; never guess an amount or date that is not visible.",
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
        { type: "text", text: `Read this receipt. Choose the category from this list only: ${JSON.stringify(categoryNames)}.` },
      ],
    }],
  });
  if (response.stop_reason === "refusal") throw new Error("The receipt couldn't be read. Type the details in instead.");
  if (!response.parsed_output) throw new Error("The receipt couldn't be read clearly. Try a sharper photo.");
  return response.parsed_output;
}

/**
 * A short plain-language letter about the month. Only totals and category names are sent,
 * never individual entries, notes, accounts or people's names.
 */
export async function writeLetter(facts: string): Promise<string> {
  const response = await anthropic().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    ...FALLBACK,
    output_config: { effort: "low" },
    system: [
      "You write a short monthly money note for a two-person household, in plain, warm, direct English.",
      "Use only the figures given. Say what changed and why it might matter, then give exactly one practical suggestion for next month.",
      "Three short paragraphs, under 170 words, no headings, no bullet points, no greeting or sign-off.",
    ].join(" "),
    messages: [{ role: "user", content: facts }],
  });
  if (response.stop_reason === "refusal") throw new Error("The letter couldn't be written this time.");
  return response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
}
