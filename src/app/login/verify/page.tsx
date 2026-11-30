import { AuthShell } from "@/components/auth-shell";
import { SignInCodeForm } from "@/components/sign-in-code-form";

export default function VerifySignInPage() {
  return (
    <AuthShell headline="One more step" sub="Your account uses two-step sign-in, so a password alone can't open it.">
      <SignInCodeForm />
    </AuthShell>
  );
}
