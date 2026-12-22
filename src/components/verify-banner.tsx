"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { MailWarning, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resendVerification } from "@/lib/auth";

export function VerifyBanner({ email }: { email: string }) {
  const [dismissed, setDismissed] = useState(false);
  const [pending, start] = useTransition();
  if (dismissed) return null;

  function resend() {
    start(async () => {
      const res = await resendVerification();
      if (res.ok) toast.success("Verification email sent — check your inbox.");
      else toast.error(res.error ?? "Couldn't send the email.");
    });
  }

  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-caution/30 bg-caution-surface px-3 py-2 text-sm sm:gap-3 sm:text-sm">
      <MailWarning className="size-4 shrink-0 text-caution " />
      <p className="min-w-0 flex-1">
        Confirm your email<span className="hidden sm:inline"> (<span className="font-medium">{email}</span>)</span> to unlock shared trackers.
      </p>
      <Button size="sm" variant="outline" className="shrink-0" onClick={resend} disabled={pending}>Resend</Button>
      <Button size="icon-sm" variant="ghost" className="shrink-0" onClick={() => setDismissed(true)} aria-label="Dismiss"><X className="size-3.5" /></Button>
    </div>
  );
}
