import { useEffect } from "react";
import { AppState } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { bindApi } from "./api";
import { useAuth } from "./auth";
import { qk, queryClient } from "./query";

export type EmailEntry = import("../../../src/lib/gmail/inbox").Entry;
export type EmailInbox = { configured: boolean; connections: import("../../../src/lib/gmail/inbox").Connection[]; entries: EmailEntry[]; found?: number; added?: number; left?: number };

/** Bank emails waiting for the signed-in person. Read by the server; the phone only shows and decides. */
export function useEmailInbox(enabled = true) {
  const api = bindApi();
  const viewKey = useAuth((s) => s.viewKey);
  return useQuery({ queryKey: qk.emails(), queryFn: () => api<EmailInbox>("/email"), enabled: enabled && !!viewKey });
}
/** Every action answers with the new list, so nothing has to be loaded again. */
export const showInbox = (inbox: EmailInbox) => queryClient.setQueryData(qk.emails(), inbox);

const HALF_HOUR = 30 * 60_000;
let looked = { key: "", at: 0 };
/** Looks for new bank emails when the app is opened or returned to. Quiet: a failure shows on Card emails, never here. */
export function useEmailCheckOnOpen(enabled: boolean) {
  const viewKey = useAuth((s) => s.viewKey);
  useEffect(() => {
    if (!enabled || !viewKey) return;
    const api = bindApi();
    let gone = false;
    const look = () => {
      if (AppState.currentState !== "active" || (looked.key === viewKey && Date.now() - looked.at < HALF_HOUR)) return;
      looked = { key: viewKey, at: Date.now() };
      void api<EmailInbox>("/email", { method: "POST", body: { action: "open" } }).then((r) => { if (!gone && r.found) showInbox(r); }).catch(() => {});
    };
    look();
    const sub = AppState.addEventListener("change", look);
    return () => { gone = true; sub.remove(); };
  }, [enabled, viewKey]);
}

/** Why this email may be a payment that is already counted. */
export const doubtAbout = (e: EmailEntry) =>
  e.match ? `Looks already added: ${e.match.name || "an entry"}, ${format(parseISO(e.match.date), "d MMM")}, ${e.match.account}.`
    : e.repeated ? "Another email waiting here looks like the same payment." : "";

export const KINDS = {
  purchase: { label: "Purchase", icon: "shopping-bag", save: "Add expense" },
  refund: { label: "Money in", icon: "corner-down-left", save: "Add money in" },
  payment: { label: "Card payment", icon: "credit-card", save: "Record payment" },
  statement: { label: "New bill", icon: "file-text", save: "Save bill" },
} as const;

export const entryTitle = (e: EmailEntry) =>
  e.kind === "purchase" || e.kind === "refund" ? e.merchant || e.subject : `${KINDS[e.kind].label} ${e.merchant}`.trim();
