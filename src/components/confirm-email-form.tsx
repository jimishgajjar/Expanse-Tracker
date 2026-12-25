"use client";

import { useActionState } from "react";
import Link from "next/link";
import { AuthHeading } from "@/components/auth-heading";
import { FormError } from "@/components/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { confirmEmail } from "@/lib/auth";

export function ConfirmEmailForm({ token, email }: { token: string; email: string }) {
  const [error, action, pending] = useActionState(confirmEmail, undefined);
  return (
    <div className="w-full space-y-6">
      <AuthHeading title="Confirm your email" sub="Enter the password you chose when you signed up, and your tracker opens." />
      <form action={action} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-sm font-medium">Email address</Label>
          <Input id="email" name="email" type="email" value={email} readOnly autoComplete="username" className="h-12 rounded-xl bg-muted px-3.5 text-base md:text-base" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password" className="text-sm font-medium">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required autoFocus className="h-12 rounded-xl bg-card px-3.5 text-base md:text-base dark:bg-card" />
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" disabled={pending} className="h-12 w-full rounded-full text-base font-semibold">{pending ? "Confirming…" : "Confirm email"}</Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Didn&apos;t create this account, or forgot the password?{" "}
        <Link href="/forgot" className="inline-flex min-h-6 items-center font-semibold text-brand underline-offset-4 hover:underline">Choose a new one</Link>
      </p>
    </div>
  );
}
