import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { bindApi } from "./api";
import { useAuth } from "./auth";
import { qk, queryClient } from "./query";
import type { Card } from "./types";

export const todayISO = () => format(new Date(), "yyyy-MM-dd");
export const shortDay = (iso: string) => format(parseISO(iso), "d MMM");
export const owedWord = (owed: number) => (owed > 0 ? "owed" : owed < 0 ? "in credit" : "nothing owed");

/** Cards with their status and look, worked out by the server so the phone has no rules of its own. */
export function useCards(enabled = true) {
  const api = bindApi();
  const viewKey = useAuth((s) => s.viewKey);
  return useQuery({
    queryKey: qk.cards(),
    queryFn: () => api<{ cards: Card[]; banks: string[] }>(`/cards?today=${todayISO()}`),
    enabled: enabled && !!viewKey,
  });
}

export const refreshCards = () => queryClient.invalidateQueries({ queryKey: qk.cards() });

/** What is left to pay from the last bill, and by when. */
export function dueLine(c: Card, money: (n: number) => string): string {
  const s = c.status;
  if (s.remaining === null) return c.statementDay ? "Enter your last bill to see what is due." : "Add a statement day to see what is due.";
  if (s.remaining === 0) return `Bill of ${shortDay(s.close!)} is paid`;
  return `${money(s.remaining)} left from the ${shortDay(s.close!)} bill${s.due ? `, ${s.overdue ? "was due" : "due"} ${shortDay(s.due)}` : ""}`;
}

/** A typed amount, with a comma accepted as the decimal point. */
export const amountOf = (text: string) => Number(text.trim().replace(",", "."));
