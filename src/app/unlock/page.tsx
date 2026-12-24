import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { PinForm } from "@/components/pin-form";
import { safeReturnPath } from "@/lib/safe-redirect";
import { getSession, pinOwed } from "@/lib/session";
import { getDb } from "@/lib/db";
import { newTabNeedsPin } from "@/lib/pin";

export const dynamic = "force-dynamic";

export default async function UnlockPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeReturnPath((await searchParams).next);
  const owed = await pinOwed();
  const session = owed ? null : await getSession();
  if (!owed && !session) redirect("/login");
  if (session && !(await newTabNeedsPin(await getDb(), session.user.id, session.sessionId))) redirect(next);
  return (
    <AuthShell locked headline="Your ledger is locked" sub="Your PIN keeps it private when the app is opened again on this device.">
      <PinForm email={owed?.email ?? session!.user.email} next={next} />
    </AuthShell>
  );
}
