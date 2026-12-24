"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { verifySignInCode } from "@/lib/auth";
import { AuthHeading } from "@/components/auth-heading";
import { FormError } from "@/components/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SignInCodeForm() {
  const [error, action, pending] = useActionState(verifySignInCode, undefined);
  const [recovery, setRecovery] = useState(false);
  return (
    <div className="w-full space-y-6">
      <AuthHeading
        title="Enter your code"
        sub={recovery ? "Type one of the recovery codes you saved when you turned on two-step sign-in. Each works once." : "Open your authenticator app and type the 6-digit code for Expense Tracker."}
      />
      <form action={action} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="code" className="text-sm font-medium">{recovery ? "Recovery code" : "6-digit code"}</Label>
          <Input
            key={recovery ? "recovery" : "code"}
            id="code"
            name="code"
            autoFocus
            required
            autoComplete={recovery ? "off" : "one-time-code"}
            inputMode={recovery ? "text" : "numeric"}
            pattern={recovery ? undefined : "[0-9 ]{6,7}"}
            maxLength={recovery ? 12 : 7}
            placeholder={recovery ? "abcd-efgh" : "123 456"}
            className="h-14 rounded-xl bg-card text-center text-xl tracking-[0.3em] md:text-xl dark:bg-card"
          />
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" disabled={pending} className="h-12 w-full rounded-full text-base font-semibold">
          {pending ? "Checking…" : "Sign in"}
        </Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" onClick={() => setRecovery((r) => !r)} className="font-medium text-brand underline-offset-4 hover:underline">
          {recovery ? "Use my authenticator app" : "I don't have my phone"}
        </button>
        <Link href="/login" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Start again</Link>
      </div>
    </div>
  );
}
