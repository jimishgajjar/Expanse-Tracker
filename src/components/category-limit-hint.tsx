"use client";

import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { CircleAlert, Gauge } from "lucide-react";
import { categoryLimits } from "@/lib/category-limits";
import { limitAfter, type CategoryLimit } from "@/lib/category-limit";
import { useFormat } from "./settings-provider";
import { cn } from "@/lib/utils";

export type SpendLine = { categoryId: string; amount: string };

/** Looks up the monthly limits behind the expense being typed. It only informs: a failed lookup never stops an entry. */
export function useCategoryLimits(active: boolean, lines: SpendLine[], date: string, exclude?: string) {
  const ids = [...new Set(lines.map((l) => l.categoryId).filter(Boolean))].sort().join(",");
  const key = active && ids && date ? JSON.stringify([ids, date, exclude ?? ""]) : "";
  const [found, setFound] = useState<{ key: string; rows: CategoryLimit[] }>({ key: "", rows: [] });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const changed = () => setVersion((v) => v + 1);
    window.addEventListener("ledger-changed", changed);
    return () => window.removeEventListener("ledger-changed", changed);
  }, []);
  useEffect(() => {
    if (!key) return;
    let live = true;
    categoryLimits({ categoryIds: ids.split(","), date, exclude })
      .then((rows) => { if (live) setFound({ key, rows }); })
      .catch(() => { if (live) setFound({ key, rows: [] }); });
    return () => { live = false; };
  }, [key, ids, date, exclude, version]);
  const rows = key && found.key === key ? found.rows : [];
  return rows.map((r) => ({
    ...r,
    ...limitAfter(r, lines.filter((l) => l.categoryId === r.categoryId).reduce((sum, l) => sum + (Number(l.amount) || 0), 0)),
  }));
}

export function CategoryLimitHint({ limits, date }: { limits: ReturnType<typeof useCategoryLimits>; date: string }) {
  const { money } = useFormat();
  const month = date ? format(parseISO(date), "MMMM") : "";
  return (
    <div role="status" className="space-y-1.5 empty:hidden">
      {limits.map((l) => (
        <div key={l.categoryId} className={cn("rounded-xl border p-3 text-xs",
          l.over ? "border-negative/40 bg-negative/10" : l.near ? "border-amber-500/40 bg-amber-500/10" : "border-border bg-muted/40")}>
          <p className="flex items-start gap-2">
            {l.over ? <CircleAlert className="mt-px size-3.5 shrink-0 text-negative" aria-hidden /> : <Gauge className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
            <span>
              <strong className="font-semibold">
                {l.over ? `Over your ${l.name} limit by ${money(-l.left)}` : `${money(l.left)} left for ${l.name} in ${month}`}
              </strong>
              <span className="block text-muted-foreground">{money(l.after)} of {money(l.limit)} used in {month}, with this expense.</span>
            </span>
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className={cn("h-full rounded-full", l.over ? "bg-negative" : l.near ? "bg-amber-500" : "bg-positive")}
              style={{ width: `${Math.max(0, Math.min(100, (l.after / l.limit) * 100))}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
