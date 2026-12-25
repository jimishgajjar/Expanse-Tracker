import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { AuthHeading } from "@/components/auth-heading";
import { ConfirmEmailForm } from "@/components/confirm-email-form";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { verificationEmailFor } from "@/lib/verify";

export const dynamic = "force-dynamic";
export const metadata = { referrer: "no-referrer" as const };

// Opening the link confirms nothing by itself: mail scanners open links too.
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const email = await verificationEmailFor(token ?? "");
  return (
    <AuthShell headline="One last step and your ledger is open." sub="Confirming your email keeps anyone else from opening an account in your name.">
      {token && email ? <ConfirmEmailForm token={token} email={email} /> : (
        <div className="w-full space-y-6">
          <AuthHeading title="This link no longer works" sub="It was already used, or it is more than a day old. Sign in, and if your email still needs confirming we'll send a new link." />
          <Link href="/login" className={cn(buttonVariants(), "h-12 w-full rounded-full text-base font-semibold")}>Sign in</Link>
        </div>
      )}
    </AuthShell>
  );
}
