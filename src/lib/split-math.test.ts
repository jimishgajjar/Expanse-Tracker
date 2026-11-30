import { describe, it, expect } from "vitest";
import { computeBalances } from "./split-math";

describe("computeBalances", () => {
  it("nets what others owe me against what I owe them", () => {
    const me = "jimish", partner = "partner";
    const net = computeBalances(me, [
      { creditorId: me, debtorId: partner, amount: 100 }, // Sam owes me 100
      { creditorId: me, debtorId: partner, amount: 50 },  // Sam owes me 50
      { creditorId: partner, debtorId: me, amount: 30 },  // I owe Sam 30
    ]);
    expect(net.get(partner)).toBe(120); // 150 - 30 → Sam owes me 120
  });

  it("is negative when I owe more than I'm owed", () => {
    const net = computeBalances("a", [{ creditorId: "b", debtorId: "a", amount: 40 }]);
    expect(net.get("b")).toBe(-40);
  });

  it("ignores IOUs that don't involve me", () => {
    const net = computeBalances("me", [{ creditorId: "x", debtorId: "y", amount: 10 }]);
    expect(net.size).toBe(0);
  });

  it("keeps separate balances per member", () => {
    const me = "me";
    const net = computeBalances(me, [
      { creditorId: me, debtorId: "x", amount: 20 },
      { creditorId: "y", debtorId: me, amount: 15 },
    ]);
    expect(net.get("x")).toBe(20);
    expect(net.get("y")).toBe(-15);
  });
});
