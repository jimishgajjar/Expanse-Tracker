import { expect, it } from "vitest";
import { layoutMoneyMap, moneyMap, type MapEntry } from "../money-map";

const entry = (type: "income" | "expense", name: string | null, amount: number): MapEntry =>
  ({ type, amount, categoryId: name, category: name ? { name } : null });
const total = (nodes: { value: number }[]) => Math.round(nodes.reduce((s, n) => s + n.value, 0) * 100) / 100;

it("shows what was kept when income covers spending", () => {
  const map = moneyMap([entry("income", "Pay", 5200), entry("expense", "Rent", 1650), entry("expense", "Food", 400.1), entry("expense", "Food", 0.2), entry("expense", null, 20)])!;
  expect(map.targets.map((t) => [t.name, t.value])).toEqual([["Rent", 1650], ["Food", 400.3], ["Uncategorised", 20], ["Kept", 3129.7]]);
  expect(total(map.targets)).toBe(total(map.sources));
});

it("draws the shortfall from the balance when spending is higher", () => {
  const map = moneyMap([entry("income", "Pay", 100), entry("expense", "Rent", 250)])!;
  expect(map.sources.map((s) => [s.name, s.value])).toEqual([["Pay", 100], ["From your balance", 150]]);
  expect(map.targets.some((t) => t.kind === "kept")).toBe(false);
});

it("groups small categories but never hides a single one behind a group", () => {
  const spend = (n: number) => Array.from({ length: n }, (_, i) => entry("expense", `C${i}`, 100 - i));
  expect(moneyMap(spend(6))!.targets).toHaveLength(6);
  const seven = moneyMap(spend(7))!.targets;
  expect(seven).toHaveLength(6);
  expect(seven[5]).toMatchObject({ name: "Everything else", value: 95 + 94 });
});

it("has nothing to draw for a period without entries", () => {
  expect(moneyMap([])).toBeNull();
  expect(moneyMap([entry("income", "Pay", 0)])).toBeNull();
});

it("joins every source to every target without losing or adding any money", () => {
  const map = moneyMap([entry("income", "Pay", 900), entry("income", "Gift", 50), entry("expense", "Rent", 700), entry("expense", "Food", 299), entry("expense", "Tea", 1)])!;
  const layout = layoutMoneyMap(map, 200, 40);
  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
  expect(sum(layout.links.map((l) => l.h))).toBeCloseTo(200, 1);
  layout.targets.forEach((t, i) => expect(sum(layout.links.filter((l) => l.target === i).map((l) => l.h))).toBeCloseTo(t.h, 1));
  for (const column of [layout.sources, layout.targets]) {
    expect(sum(column.map((n) => n.slot))).toBeCloseTo(layout.height, 5);
    expect(Math.min(...column.map((n) => n.slot))).toBeGreaterThanOrEqual(40);
  }
});
