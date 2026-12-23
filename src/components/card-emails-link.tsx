import Link from "next/link";
import { Mail } from "lucide-react";

/** Menu link to the card emails found in Gmail. The slim menu shows a dot, the open one the number. */
export function CardEmailsLink({ waiting }: { waiting: number }) {
  return (
    <Link href="/email-inbox" data-tip={waiting > 0 ? `Card emails, ${waiting} waiting` : undefined} className="nav-item group focus-visible:outline-2 focus-visible:outline-brand">
      <Mail className="size-[18px] shrink-0" aria-hidden />
      {waiting > 0 && <span aria-hidden className="nav-dot absolute top-1.5 left-7 size-2.5 rounded-full border-2 border-card bg-brand" />}
      <span className="nav-rail-name">Card emails</span>
      {waiting > 0 && (
        <span className="nav-rail-name ml-auto shrink-0 rounded-full bg-mint px-2 py-0.5 text-xs font-semibold tabular-nums text-mint-foreground">
          {waiting}<span className="sr-only"> waiting for review</span>
        </span>
      )}
    </Link>
  );
}
