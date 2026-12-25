"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { shrinkPhoto } from "@/lib/shrink-photo";

export const receiptUrl = (transactionId: string) => "/api/receipts/" + encodeURIComponent(transactionId);

export async function receiptRequest(path: string, options?: RequestInit) {
  const response = await fetch(path, { ...options, cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw Error(body.error || "Receipt unavailable.");
  return body;
}

/** Send one photo for an entry that is already saved. Gives up after 45 seconds, so a weak connection cannot hold a form open. */
export async function sendReceipt(transactionId: string, photo: Blob) {
  await receiptRequest(receiptUrl(transactionId), { method: "POST", headers: { "Content-Type": photo.type }, body: photo, signal: AbortSignal.timeout(45_000) });
}

/** Phones and tablets have a camera app of their own that takes better pictures than a page can. */
const hasCameraApp = () => window.matchMedia("(pointer: coarse)").matches;

function cameraProblem(e: unknown) {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "The camera is blocked. Allow it for this site in your browser, or choose a photo instead.";
  if (name === "NotFoundError") return "No camera was found. Choose a photo instead.";
  return "The camera could not start. Another app may be using it. You can choose a photo instead.";
}

function LiveCamera({ onPhoto, onClose, onProblem }: { onPhoto: (photo: Blob) => void; onClose: () => void; onProblem: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const problem = useRef(onProblem);
  useEffect(() => {
    let gone = false, stream: MediaStream | undefined;
    void (async () => {
      try {
        if (!navigator.mediaDevices) throw Error();
        const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        // Closed while the browser was still asking: never leave the camera on.
        if (gone || !video.current) { got.getTracks().forEach((t) => t.stop()); return; }
        stream = got;
        video.current.srcObject = got;
      } catch (e) { if (!gone) problem.current(cameraProblem(e)); }
    })();
    return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  function take() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")!.drawImage(v, 0, 0);
    canvas.toBlob((photo) => photo ? onPhoto(photo) : onProblem("The picture could not be taken. Try again."), "image/jpeg", 0.9);
  }
  return (
    <div className="space-y-2">
      <video ref={video} autoPlay playsInline muted aria-label="Camera view" onLoadedData={() => setReady(true)}
        className="aspect-video w-full rounded-xl border border-border bg-black object-contain" />
      {!ready && <p role="status" className="text-xs text-muted-foreground">Starting the camera. Your browser may ask for permission.</p>}
      <div className="flex gap-2">
        <Button type="button" disabled={!ready} className="min-h-11 flex-1" onClick={take}><Camera aria-hidden />Take picture</Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>Close camera</Button>
      </div>
    </div>
  );
}

/** Two ways to get a photo. It is made small enough to send before it is handed over. */
export function PhotoButtons({ disabled, onPhoto }: { disabled?: boolean; onPhoto: (photo: Blob) => void }) {
  const file = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null);
  const [live, setLive] = useState(false), [error, setError] = useState(""), [working, setWorking] = useState(false);
  async function prepare(photo: Blob) {
    setLive(false);
    setError("");
    if (photo.size > 25 * 1024 * 1024) { setError("Choose a photo up to 25 MB."); return; }
    setWorking(true);
    try { onPhoto(await shrinkPhoto(photo)); } finally { setWorking(false); }
  }
  const picked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const photo = e.target.files?.[0];
    e.target.value = "";
    if (photo) void prepare(photo);
  };
  const off = disabled || working;
  return (
    <div className="space-y-2">
      <input ref={file} type="file" accept="image/jpeg,image/png" hidden aria-label="Choose a receipt photo" onChange={picked} />
      <input ref={camera} type="file" accept="image/jpeg,image/png" capture="environment" hidden aria-label="Take a receipt photo" onChange={picked} />
      {live
        ? <LiveCamera onPhoto={(photo) => void prepare(photo)} onClose={() => setLive(false)} onProblem={(text) => { setLive(false); setError(text); }} />
        : <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" disabled={off} className="min-h-11 min-w-0" onClick={() => {
            setError("");
            if (hasCameraApp()) camera.current?.click(); else setLive(true);
          }}><Camera aria-hidden />Take photo</Button>
          <Button type="button" variant="outline" disabled={off} className="min-h-11 min-w-0" onClick={() => { setError(""); file.current?.click(); }}><ImagePlus aria-hidden />Choose photo</Button>
        </div>}
      {working && <p role="status" className="text-xs text-muted-foreground">Preparing the photo…</p>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function Waiting({ photo, disabled, onRemove }: { photo: Blob; disabled?: boolean; onRemove: () => void }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- a photo still on this device, never fetched */}
      <img ref={image} alt="Receipt photo to attach" className="size-16 shrink-0 rounded-lg border border-border object-cover" />
      <p className="min-w-0 flex-1 text-xs text-muted-foreground">This photo is attached when you save the entry.</p>
      <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label="Remove photo" onClick={onRemove}><Trash2 aria-hidden /></Button>
    </div>
  );
}

/** For an entry not saved yet: the photo waits in the form and is sent right after the entry. */
export function NewReceipt({ photo, disabled, onChange }: { photo: Blob | null; disabled?: boolean; onChange: (photo: Blob | null) => void }) {
  return photo ? <Waiting photo={photo} disabled={disabled} onRemove={() => onChange(null)} /> : <PhotoButtons disabled={disabled} onPhoto={onChange} />;
}

type Info = { id: string; bytes: number; download: string };

/** The photo already kept with an entry, and everything that can be done with it. */
export function SavedReceipt({ transactionId, canEdit }: { transactionId: string; canEdit: boolean }): ReactNode {
  const url = receiptUrl(transactionId);
  const [receipt, setReceipt] = useState<Info | null>(null), [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [confirm, setConfirm] = useState(false);
  useEffect(() => {
    let gone = false;
    receiptRequest(url).then((body) => { if (!gone) { setReceipt(body.receipt); setLoaded(true); } },
      (e) => { if (!gone) setError(e instanceof Error ? e.message : "Couldn’t load receipt."); });
    return () => { gone = true; };
  }, [url]);
  async function refresh() {
    const body = await receiptRequest(url);
    setReceipt(body.receipt);
    setLoaded(true);
  }
  async function run(task: () => Promise<void>) {
    setBusy(true); setConfirm(false); setError("");
    try { await task(); } catch (e) { setError(e instanceof Error ? e.message : "Couldn’t load receipt."); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-3 text-sm">
      {(busy || (!loaded && !error)) && <p role="status" className="text-xs text-muted-foreground">Working…</p>}
      {error && <p role="alert" className="text-destructive">{error} <button type="button" className="min-h-8 underline" disabled={busy} onClick={() => void run(refresh)}>Refresh</button></p>}
      {loaded && (receipt ? <>
        <Image src={receipt.download + "&view=1"} alt="Attached receipt" unoptimized width={480} height={640}
          className="max-h-96 w-full rounded-lg border object-contain" onError={() => setError("Preview unavailable. Refresh to request a new link.")} />
        <p>Receipt photo · {Math.ceil(receipt.bytes / 1024)} KB</p>
        {confirm ? <div className="space-y-2">
          <p>Remove the saved photo from this transaction?</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void run(async () => { await receiptRequest(url + "?file=" + encodeURIComponent(receipt.id), { method: "DELETE" }); await refresh(); })}>Remove photo</Button>
            <Button type="button" variant="ghost" onClick={() => setConfirm(false)}>Keep photo</Button>
          </div>
        </div> : <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => void run(async () => {
            const { receipt: fresh } = await receiptRequest(url);
            if (!fresh || fresh.id !== receipt.id) { await refresh(); return; }
            const a = document.createElement("a"); a.href = fresh.download; a.download = "receipt.jpg"; a.click();
          })}>Download receipt</Button>
          {canEdit && <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>Remove receipt</Button>}
        </div>}
      </> : canEdit
        ? <PhotoButtons disabled={busy} onPhoto={(photo) => void run(async () => { await sendReceipt(transactionId, photo); await refresh(); })} />
        : <p>No receipt attached.</p>)}
    </div>
  );
}
