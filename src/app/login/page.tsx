import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "@/components/login-form";
import { googleLoginReady } from "@/lib/google-login";
import { safeReturnPath } from "@/lib/safe-redirect";
import { getSession, pinOwed } from "@/lib/session";
import { redirect } from "next/navigation";

const PROBLEMS: Record<string, string> = {
  pin: "Too many wrong PINs. Sign in again, then you can choose a new PIN in Settings.",
  google: "Google didn't answer. Try again in a minute.",
  "google-cancelled": "Google sign-in was cancelled.",
  "google-expired": "That Google sign-in took too long. Try again.",
  "google-email": "Google sign-in works with Gmail and Google Workspace addresses. Use your email and password instead.",
  "google-confirm": "An account with this email exists, but the email was never confirmed. Sign in with your password and confirm it first.",
  "google-other": "This account is already joined to a different Google account. Use that one, or your password.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; problem?: string }>;
}) {
  const { next, problem } = await searchParams;
  // Signed in already, only the PIN is missing.
  if (await pinOwed()) redirect(`/unlock?${new URLSearchParams({ next: safeReturnPath(next) })}`);
  // Signing in on top of an open session confuses the page checks, so go straight in instead.
  if (await getSession()) redirect(safeReturnPath(next));
  return (
    <AuthShell
      headline="Pick up where your ledger left off."
      sub="Balances, budgets and shared splits — exactly as you left them, on every device."
    >
      <LoginForm next={next || "/"} google={googleLoginReady()} problem={PROBLEMS[problem ?? ""]} />
    </AuthShell>
  );
}
