import { AuthShell } from "@/components/auth-shell";
import { SignupForm } from "@/components/signup-form";
import { googleLoginReady } from "@/lib/google-login";

// The Google button depends on settings read when the page is asked for, not when it is built.
export const dynamic = "force-dynamic";

export default function SignupPage() {
  return (
    <AuthShell
      headline="Every rupee, clearly accounted for."
      sub="Start with a blank ledger and one transaction. Budgets, subscriptions and shared splits are there when you want them."
    >
      <SignupForm google={googleLoginReady()} />
    </AuthShell>
  );
}
