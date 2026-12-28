import { NextResponse } from "next/server";
import type { AppDb } from "./db";
import type { User } from "./db/schema";
import { checkSecondFactor, needsSecondFactor } from "./mfa";
import { userWorkspaces } from "./mobile-api";
import { createApiSession } from "./session";
import { trackerAtSignIn } from "./shared-tracker";

/**
 * Two-step sign-in applies to the app too: a password or a Google account alone is not enough.
 * Returns the answer that asks for the code, or null when the person may come in.
 */
export async function askForCode(db: AppDb, userId: string, code: string | undefined): Promise<NextResponse | null> {
  if (!(await needsSecondFactor(db, userId))) return null;
  if (!code) return NextResponse.json({ error: "Enter the code from your authenticator app.", code: "mfa_required" }, { status: 401 });
  if (await checkSecondFactor(db, userId, code)) return null;
  return NextResponse.json({ error: "That code didn't work. Try the newest code.", code: "mfa_required" }, { status: 401 });
}

/** Everything the app needs once someone is in, with a new token of its own. */
export async function mobileSession(u: User): Promise<NextResponse> {
  const workspaces = await userWorkspaces(u.id);
  const activeWorkspaceId = await trackerAtSignIn(u.id, workspaces);
  return NextResponse.json({
    token: await createApiSession(u.id, activeWorkspaceId),
    user: { id: u.id, email: u.email, name: u.name, emailVerified: !!u.emailVerifiedAt },
    workspaces, activeWorkspaceId,
  });
}
