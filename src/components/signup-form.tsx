"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { signup } from "@/lib/auth";
import { SIGNUP_CONFIRM } from "@/lib/auth-constants";
import { AuthHeading } from "@/components/auth-heading";
import { GoogleButton } from "@/components/google-button";
import { FormError } from "@/components/form-error";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SignupForm({ google = false }: { google?: boolean }) {
  const [error, action, pending] = useActionState(signup, undefined);
  const [showPassword, setShowPassword] = useState(false);

  if (error === SIGNUP_CONFIRM) return (
    <div className="w-full space-y-6" role="status">
      <AuthHeading title="Check your email" sub="We sent you a link. Open it and enter the password you just chose, and your tracker opens." />
      <p className="text-sm text-muted-foreground">Nothing after a few minutes? Look in your spam folder, or sign in and we&apos;ll send a new link.</p>
      <Link href="/login" className={cn(buttonVariants(), "h-12 w-full rounded-full text-base font-semibold")}>Go to sign in</Link>
    </div>
  );

  return (
    <div className="w-full space-y-6">
      <AuthHeading
        title="Create an account"
        sub="Start tracking your money with a calm, private ledger."
      />

      {google && <GoogleButton />}

      <form action={action} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="name" className="text-sm font-medium">
            Full name <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <div className="relative">
            <User
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="name"
              name="name"
              autoComplete="name"
              placeholder="Jane Doe"
              className="h-12 rounded-xl bg-card pl-10 pr-3 text-base hover:border-foreground/30 md:text-base dark:bg-card"
              autoFocus
            />
          </div>
        </div>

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
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password" className="text-sm font-medium">
            Password
          </Label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="••••••••"
              className="h-12 rounded-xl bg-card pl-10 pr-10 text-base hover:border-foreground/30 md:text-base dark:bg-card"
              minLength={8}
              aria-describedby="password-hint"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition-colors hover:text-foreground"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
            </button>
          </div>
          <p id="password-hint" className="text-xs text-muted-foreground">
            At least 8 characters, and not a common password.
          </p>
        </div>

        <FormError>{error}</FormError>

        <Button
          type="submit"
          className="group mt-2 h-12 w-full gap-2 rounded-full text-base font-semibold"
          disabled={pending}
        >
          {pending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>Creating account…</span>
            </>
          ) : (
            <>
              <span>Create account</span>
            </>
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="inline-flex min-h-6 items-center font-semibold text-brand underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
