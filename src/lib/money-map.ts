// The money map on Overview: where a period's income came from and where it went.
// Pure arithmetic and geometry, so the drawing component only has to paint.

export type MapEntry = { type: string; amount: number; categoryId: string | null; category?: { name: string } | null };
export type MapNode = { key: string; categoryId: string | null; name: string; value: number; kind: "income" | "balance" | "expense" | "other" | "kept" };
export type MoneyMap = { sources: MapNode[]; targets: MapNode[]; income: number; expense: number; total: number };

const cents = (n: number) => Math.round(n * 100) / 100;

/** Totals by category, largest first. Past `max` the rest are added together; one leftover keeps its own name. */
function ranked(entries: MapEntry[], kind: "income" | "expense", max: number, restName: string): MapNode[] {
  const totals = new Map<string, MapNode>();
  for (const e of entries) {
    if (e.type !== kind || !(e.amount > 0)) continue;
    const key = `${kind}:${e.categoryId ?? "none"}`;
    const node = totals.get(key) ?? { key, categoryId: e.categoryId, name: e.category?.name ?? "Uncategorised", value: 0, kind };
    node.value += e.amount;
    totals.set(key, node);
  }
  const all = [...totals.values()].map((n) => ({ ...n, value: cents(n.value) })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  if (all.length <= max + 1) return all;
  const rest = cents(all.slice(max).reduce((s, n) => s + n.value, 0));
  return [...all.slice(0, max), { key: `${kind}:rest`, categoryId: null, name: restName, value: rest, kind: "other" }];
}

/** Both sides always add up to the same total: what is left is "Kept", and what is missing came from the balance. */
export function moneyMap(entries: MapEntry[]): MoneyMap | null {
  const sources = ranked(entries, "income", 3, "Other income");
  const targets = ranked(entries, "expense", 5, "Everything else");
  const income = cents(sources.reduce((s, n) => s + n.value, 0));
  const expense = cents(targets.reduce((s, n) => s + n.value, 0));
  const total = Math.max(income, expense);
  if (total <= 0) return null;
  const left = cents(income - expense);
  if (left > 0) targets.push({ key: "kept", categoryId: null, name: "Kept", value: left, kind: "kept" });
  if (left < 0) sources.push({ key: "balance", categoryId: null, name: "From your balance", value: -left, kind: "balance" });
  return { sources, targets, income, expense, total };
}

type Placed = { slot: number; y: number; h: number };
export type MapLayout = {
  height: number;
  sources: Placed[];
  targets: Placed[];
  links: { source: number; target: number; from: number; to: number; h: number }[];
};

/**
 * Place both columns. Every row is at least `row` tall so its label fits, while the ribbons keep
 * their true proportions and sit in the middle of their row.
 */
export function layoutMoneyMap(map: MoneyMap, thickness = 210, row = 40): MapLayout {
  const size = (n: MapNode) => (n.value / map.total) * thickness;
  const sum = (nodes: MapNode[]) => nodes.reduce((s, n) => s + Math.max(row, size(n) + 6), 0);
  const height = Math.max(sum(map.sources), sum(map.targets));
  const place = (nodes: MapNode[]) => {
    // Share spare height between the rows, so the shorter column still fills the panel.
    const spare = (height - sum(nodes)) / nodes.length;
    let top = 0;
    return nodes.map((n) => {
      const h = size(n), slot = Math.max(row, h + 6) + spare;
      const placed = { slot, y: top + (slot - h) / 2, h };
      top += slot;
      return placed;
    });
  };
  const sources = place(map.sources), targets = place(map.targets);

  const links: MapLayout["links"] = [];
  let s = 0, usedSource = 0;
  map.targets.forEach((_, t) => {
    let usedTarget = 0;
    while (s < sources.length && targets[t].h - usedTarget > 0.01) {
      const h = Math.min(targets[t].h - usedTarget, sources[s].h - usedSource);
      if (h > 0.01) links.push({ source: s, target: t, from: sources[s].y + usedSource, to: targets[t].y + usedTarget, h });
      usedTarget += h;
      usedSource += h;
      if (sources[s].h - usedSource <= 0.01) { s += 1; usedSource = 0; }
    }
  });
  return { height, sources, targets, links };
}
