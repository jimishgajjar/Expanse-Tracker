/** A category's monthly limit and what the month has already used. */
export type CategoryLimit = { categoryId: string; name: string; limit: number; spent: number };

/** Where a category stands once `amount` more is spent. Counted in cents, so totals never drift. */
export function limitAfter(l: Pick<CategoryLimit, "limit" | "spent">, amount: number) {
  const cents = (n: number) => Math.round(n * 100);
  const limit = cents(l.limit), after = cents(l.spent) + cents(Number.isFinite(amount) && amount > 0 ? amount : 0);
  return {
    after: after / 100,
    /** Below zero when the limit is passed. */
    left: (limit - after) / 100,
    over: after > limit,
    near: after <= limit && after >= limit * 0.8,
  };
}
