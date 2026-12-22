// How many card emails wait for the signed-in member, for the menu and the Overview.
import { cache } from "react";
import { getDb } from "../db";
import { getCurrentUser } from "../session";
import { getActiveRole, getActiveWorkspaceId } from "../workspace";
import { canEditSharedLedger } from "../household-access";
import { countWaiting } from "./inbox";

/** Null when this member cannot use card emails. A failed count never stops a page from loading. */
export const emailsWaiting = cache(async (): Promise<number | null> => {
  const [workspace, user, role] = await Promise.all([getActiveWorkspaceId(), getCurrentUser(), getActiveRole()]);
  if (!workspace || !user || !canEditSharedLedger(role)) return null;
  return countWaiting(await getDb(), { workspace, user: user.id }).catch(() => 0);
});
