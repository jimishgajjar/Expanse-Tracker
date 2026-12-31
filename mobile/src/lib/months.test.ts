import { expect, it } from "vitest";
import { addMonth, longMonth, monthName } from "./months";

it("steps across years and names months", () => {
  expect(addMonth("2026-01", -1)).toBe("2025-12");
  expect(addMonth("2026-12", 1)).toBe("2027-01");
  expect(longMonth("2026-12")).toBe("December 2026");
  expect(monthName("2026-02")).toBe("February");
});
