import { describe, expect, it } from "vitest";
import { canNavigate, comparePeriod, getRange, shiftAnchor } from "@/lib/dates";
import { makeFormatters } from "@/lib/format";
import { bucketize } from "@/lib/buckets";

describe("date ranges", () => {
  it("month range is [1st, next 1st)", () => {
    const r = getRange("month", "2026-06-15");
    expect(r.start).toBe("2026-06-01");
    expect(r.end).toBe("2026-07-01");
  });

  it("year range spans the calendar year", () => {
    const r = getRange("year", "2026-06-15");
    expect(r.start).toBe("2026-01-01");
    expect(r.end).toBe("2027-01-01");
  });

  it("all-time range covers everything", () => {
    const r = getRange("all", "2026-06-15");
    expect(r.start < "2000-01-01").toBe(true);
    expect(r.end > "2100-01-01").toBe(true);
  });

  it("shiftAnchor moves a month forward and back", () => {
    expect(shiftAnchor("month", "2026-06-15", 1)).toBe("2026-07-15");
    expect(shiftAnchor("month", "2026-06-15", -1)).toBe("2026-05-15");
  });

  it("only 'all' cannot navigate", () => {
    expect(canNavigate("all")).toBe(false);
    expect(canNavigate("month")).toBe(true);
  });
});

describe("fair comparisons", () => {
  const against = (type: Parameters<typeof comparePeriod>[0], anchor: string, today: string) => {
    const p = comparePeriod(type, anchor, today);
    return p && [p.start, p.end, p.currentEnd, p.label];
  };

  it("sets a running month against the same days of the one before", () => {
    expect(against("month", "2026-12-10", "2026-12-10")).toEqual(["2026-11-01", "2026-11-11", "2026-12-11", "1–10 Nov"]);
    expect(against("month", "2026-12-01", "2026-12-01")).toEqual(["2026-11-01", "2026-11-02", "2026-12-02", "1 Nov"]);
    expect(against("month", "2027-01-24", "2027-01-24")).toEqual(["2026-12-01", "2026-12-25", "2027-01-25", "1–24 Dec 2026"]);
  });

  it("uses the whole month once it is over, or on its last day", () => {
    expect(against("month", "2026-11-15", "2026-12-10")).toEqual(["2026-10-01", "2026-11-01", "2026-12-01", "October"]);
    expect(against("month", "2027-02-28", "2027-02-28")).toEqual(["2027-01-01", "2027-02-01", "2027-03-01", "January"]);
  });

  it("never runs past the end of a shorter month", () => {
    for (const day of ["28", "29", "30"]) expect(against("month", "2027-03-01", `2027-03-${day}`)?.[1]).toBe("2027-03-01");
  });

  it("does the same for weeks, years and leap days", () => {
    expect(against("week", "2026-12-24", "2026-12-24")).toEqual(["2026-12-14", "2026-12-18", "2026-12-25", "14–17 Dec"]);
    expect(against("year", "2026-12-24", "2026-12-24")).toEqual(["2025-01-01", "2025-12-25", "2026-12-25", "1 Jan – 24 Dec 2025"]);
    expect(against("year", "2028-02-28", "2028-02-28")?.[1]).toBe("2027-03-01");
    expect(against("year", "2028-02-29", "2028-02-29")?.[1]).toBe("2027-03-01");
    expect(against("day", "2026-12-24", "2026-12-24")).toEqual(["2026-12-23", "2026-12-24", "2026-12-25", "23 Dec"]);
  });

  it("compares nothing for all time or a month that hasn't started", () => {
    expect(against("all", "2026-12-10", "2026-12-10")).toBeNull();
    expect(against("month", "2027-01-10", "2026-12-10")).toBeNull();
  });
});

describe("money formatting", () => {
  const { money, signedMoney, balanceMoney } = makeFormatters("$", "en-US");

  it("always shows two decimals", () => expect(money(1234.56)).toBe("$1,234.56"));
  it("keeps trailing-zero cents", () => expect(money(1234.5)).toBe("$1,234.50"));
  it("signs transactions", () => {
    expect(signedMoney(100)).toBe("+$100.00");
    expect(signedMoney(-100)).toBe("−$100.00");
  });
  it("shows a minus only for negative balances", () => {
    expect(balanceMoney(-50)).toBe("−$50.00");
    expect(balanceMoney(50)).toBe("$50.00");
  });
});

describe("trend buckets", () => {
  it("buckets a month by day and sums income/expense", () => {
    const txns = [
      { type: "expense" as const, amount: 100, date: "2026-06-05" },
      { type: "income" as const, amount: 200, date: "2026-06-05" },
      { type: "expense" as const, amount: 50, date: "2026-06-10" },
    ];
    const buckets = bucketize(txns, "month", "2026-06-01", "2026-07-01");
    expect(buckets.length).toBe(30); // June
    const d5 = buckets.find((b) => b.label === "5 Jun");
    expect(d5?.expense).toBe(100);
    expect(d5?.income).toBe(200);
    expect(buckets.find((b) => b.label === "10 Jun")?.expense).toBe(50);
  });
});
