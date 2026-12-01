"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { parseQuickEntry, type ParsedEntry } from "@/lib/quick-parse";
import { readReceiptPhoto, receiptReadingAvailable } from "@/lib/capture-actions";
import { todayISO } from "@/lib/dates";
import type { AccountDTO, CategoryDTO } from "@/lib/queries";

/**
 * Shrink a photo to a readable JPEG under ~900 KB before upload: receipts don't need camera
 * resolution, and it keeps uploads within the server's request limit. Also turns iPhone
 * HEIC photos into JPEG where the browser can open them.
 */
async function shrinkPhoto(f: File): Promise<Blob> {
  const bitmap = await createImageBitmap(f).catch(() => null);
  if (!bitmap) return f;
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.82, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", quality));
    if (blob && blob.size < 900_000) return blob;
  }
  return f;
}

export type CaptureFill = Partial<Omit<ParsedEntry, "note">> & { note?: string };

/**
 * Two faster ways to fill the entry form: type it as a sentence, or photograph the receipt.
 * Both only fill the fields below; nothing is saved until Save.
 */
export function QuickCapture({ accounts, categories, onFill }: {
  accounts: AccountDTO[]; categories: CategoryDTO[]; onFill: (fill: CaptureFill) => void;
}) {
  const [text, setText] = useState("");
  const [camera, setCamera] = useState(false);
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { void receiptReadingAvailable().then(setCamera).catch(() => setCamera(false)); }, []);

  function fillFromText() {
    if (!text.trim()) return;
    const parsed = parseQuickEntry(text, {
      today: todayISO(),
      accounts: accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name, card: a.type === "card" })),
      categories: categories.map((c) => ({ id: c.id, name: c.name })),
    });
    // Only keep a category that matches the type the sentence describes.
    if (parsed.categoryId && categories.find((c) => c.id === parsed.categoryId)?.kind !== parsed.type) delete parsed.categoryId;
    onFill(parsed);
    setText("");
  }

  function readPhoto(f: File | undefined) {
    if (!f) return;
    start(async () => {
      const form = new FormData();
      form.set("photo", await shrinkPhoto(f), "receipt.jpg");
      const r = await readReceiptPhoto(form);
      if (file.current) file.current.value = "";
      if (!r.ok) { toast.error(r.error); return; }
      onFill({ type: "expense", amount: r.fill.amount || undefined, note: r.fill.note, date: r.fill.date || undefined, categoryId: r.fill.categoryId ?? undefined });
      toast.success(r.fill.amount ? "Receipt read. Check the details, then save." : "Read what it could. Add the amount, then save.");
    });
  }

  return (
    <div className="space-y-1.5">
      {/* Not a form: this sits inside the entry form, and Enter must fill it without saving. */}
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Sparkles className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-brand" aria-hidden />
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!e.nativeEvent.isComposing) fillFromText(); } }}
            onBlur={() => text.trim() && fillFromText()}
            placeholder="Type it: 40 Costco groceries yesterday"
            aria-label="Describe the entry in a sentence"
            className="pl-9"
          />
        </div>
        {camera && (
          <>
            <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1}
              aria-hidden onChange={(e) => readPhoto(e.target.files?.[0])} />
            <Button type="button" variant="outline" disabled={pending} onClick={() => file.current?.click()} aria-label="Read a receipt photo" className="shrink-0">
              <Camera className="size-4" /> {pending ? "Reading…" : "Receipt"}
            </Button>
          </>
        )}
      </div>
      {camera && <p className="text-[11px] text-muted-foreground">Receipt photos are read by Claude and not stored.</p>}
    </div>
  );
}
