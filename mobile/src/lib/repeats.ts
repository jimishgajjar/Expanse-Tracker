/** How often a schedule repeats, in the same words as the website. */
export const REPEATS = [{ value: "weekly", label: "Weekly" }, { value: "biweekly", label: "Every 2 weeks" }, { value: "monthly", label: "Monthly" }, { value: "yearly", label: "Yearly" }];
export const repeatLabel = (freq: string) => REPEATS.find((r) => r.value === freq)?.label ?? freq;
export const repeatUnit = (freq: string) => (freq === "weekly" ? "week" : freq === "biweekly" ? "2-week period" : freq === "yearly" ? "year" : "month");
