"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Mail, MailCheck } from "lucide-react";
import { requestPasswordReset } from "@/lib/reset";
import { AuthHeading } from "@/components/auth-heading";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function ForgotForm() {
  const [result, action, pending] = useActionState(requestPasswordReset, undefined);

  if (result === "sent") {
    return (
      <div className="w-full space-y-5">
        <span className="grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand ring-1 ring-brand/20">
          <MailCheck className="size-6" />
        </span>
        <AuthHeading title="Check your inbox" sub="If an account exists for that email, a reset link is on its way." />
        <p className="text-xs leading-relaxed text-muted-foreground">
          No email provider configured? The reset link is printed in the server console.
        </p>
        <Link href="/login" className={cn(buttonVariants({ variant: "outline" }), "h-11 w-full rounded-xl font-semibold")}>
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <AuthHeading title="Reset your password" sub="Enter your email and we'll send you a link to set a new one." />
      <form action={action} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-sm font-medium">
            Email address
          </Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              className="h-12 rounded-xl bg-card pl-10 pr-3 text-base hover:border-foreground/30 md:text-base dark:bg-card"
              autoFocus
              required
            />
          </div>
        </div>

        <Button
          type="submit"
          className="group mt-2 h-12 w-full gap-2 rounded-full text-base font-semibold"
          disabled={pending}
        >
          {pending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>Sending link…</span>
            </>
          ) : (
            <>
              <span>Send reset link</span>
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </Button>

        <p className="text-center text-sm text-muted-foreground pt-2">
          Remembered your password?{" "}
          <Link href="/login" className="font-semibold text-brand hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
