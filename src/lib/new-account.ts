import type { AppDb } from "./db";
import { users, workspaceMembers, workspaces } from "./db/schema";
import { seed } from "./db/seed";
import { pilotAvailable } from "./pilot-release";

/** A new person and their own first tracker. Null when the email is already taken. */
export async function createUserAndTracker(db: AppDb, who: { email: string; name: string; passwordHash: string; verified?: boolean }) {
  const [u] = await db.insert(users).values({
    email: who.email, name: who.name, passwordHash: who.passwordHash, emailVerifiedAt: who.verified ? new Date() : null,
  }).onConflictDoNothing().returning();
  if (!u) return null;
  const [w] = await db
    .insert(workspaces)
    .values({ name: `${who.name || who.email.split("@")[0]}'s tracker`, ownerId: u.id })
    .returning();
  await db.insert(workspaceMembers).values({ workspaceId: w.id, userId: u.id, role: "owner" });
  await seed(db, w.id, { emptyAccounts: pilotAvailable() });
  return { userId: u.id, workspaceId: w.id };
}
