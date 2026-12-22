"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useFormat } from "./settings-provider";
import { layoutMoneyMap, moneyMap, type MapEntry, type MapNode } from "@/lib/money-map";
import { cn } from "@/lib/utils";

// Tints for the engraving-green ground, which is dark in both themes. Every ribbon is also named beside it.
const TINTS = ["#f0b9ae", "#e3b871", "#9cc3dd", "#c9b8e8", "#e8a27c", "#d7dc93"];
const REST = "#b5cfc4", KEPT = "#5fd0a8";
const W = 100;

/** Fine lines running along a ribbon, like the engraving on a banknote. */
function engraving(from: number, to: number, h: number) {
  const lines = Math.max(1, Math.min(14, Math.round(h / 7)));
  return Array.from({ length: lines }, (_, i) => {
    const at = ((i + 0.5) / lines) * h;
    return `M0 ${from + at}C45 ${from + at} 55 ${to + at} ${W} ${to + at}`;
  }).join("");
}

export function MoneyMapPanel({ transactions, rangeLabel }: { transactions: MapEntry[]; rangeLabel: string }) {
  const { money } = useFormat();
  const map = useMemo(() => moneyMap(transactions), [transactions]);
  const layout = useMemo(() => (map ? layoutMoneyMap(map, Math.min(230, 75 * Math.max(map.sources.length, map.targets.length))) : null), [map]);
  if (!map || !layout) return null;

  // A category keeps its tint while it stays among those shown, whatever its rank.
  const names = map.targets.filter((t) => t.kind === "expense").map((t) => t.name).sort((a, b) => a.localeCompare(b));
  const tint = (t: MapNode) => (t.kind === "kept" ? KEPT : t.kind === "other" ? REST : TINTS[names.indexOf(t.name) % TINTS.length]);
  const share = (t: MapNode) => { const pct = (t.value / map.total) * 100; return pct < 1 ? "under 1%" : `${Math.round(pct)}%`; };

  return (
    <section aria-labelledby="money-map-title" className="overflow-hidden rounded-xl bg-brand-deep p-4 text-brand-deep-foreground sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="money-map-title" className="font-display text-lg font-semibold">Where your money went</h2>
        <p className="text-xs opacity-80">{rangeLabel} · transfers not counted</p>
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,5.75rem)_minmax(2.5rem,1fr)_minmax(0,9.5rem)] gap-x-2 sm:grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_minmax(0,19rem)] sm:gap-x-3">
        <ul aria-label="Money in">
          {map.sources.map((s, i) => (
            <li key={s.key} className="flex min-w-0 flex-col justify-center gap-0.5 text-right" style={{ height: layout.sources[i].slot }}>
              <span className="truncate text-xs leading-4 opacity-85" title={s.name}>{s.name}</span>
              <span className="amount truncate text-xs leading-4 font-semibold sm:text-base sm:leading-5">{money(s.value)}</span>
            </li>
          ))}
        </ul>
        <svg viewBox={`0 0 ${W} ${layout.height}`} preserveAspectRatio="none" className="w-full" style={{ height: layout.height }} aria-hidden focusable="false">
          {layout.links.map((l) => {
            const color = tint(map.targets[l.target]);
            return (
              <g key={`${l.source}-${l.target}`}>
                <path d={`M0 ${l.from}C45 ${l.from} 55 ${l.to} ${W} ${l.to}V${l.to + Math.max(l.h, 1)}C55 ${l.to + l.h} 45 ${l.from + l.h} 0 ${l.from + Math.max(l.h, 1)}Z`} fill={color} fillOpacity="0.34" />
                <path d={engraving(l.from, l.to, l.h)} fill="none" stroke={color} strokeOpacity="0.8" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        <ul aria-label="Money out">
          {map.targets.map((t, i) => {
            const row = (
              <>
                <span aria-hidden className="w-1 shrink-0 self-center rounded-full" style={{ height: Math.max(8, layout.targets[i].h), background: tint(t) }} />
                <span className="min-w-0 flex-1 self-center sm:flex sm:items-baseline sm:justify-between sm:gap-3">
                  <span className={cn("block truncate text-xs leading-4 sm:text-sm", t.categoryId && "group-hover:underline")} title={t.name}>{t.name}</span>
                  <span className="block shrink-0 truncate text-xs leading-4 sm:text-sm"><span className="amount font-semibold">{money(t.value)}</span><span className="text-xs opacity-80"> · {share(t)}</span></span>
                </span>
              </>
            );
            const box = "group flex h-full gap-2 rounded focus-visible:outline-2 focus-visible:outline-current";
            return (
              <li key={t.key} style={{ height: layout.targets[i].slot }}>
                {t.categoryId ? <Link href={`/categories/${encodeURIComponent(t.categoryId)}`} className={box}>{row}</Link> : <div className={box}>{row}</div>}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
