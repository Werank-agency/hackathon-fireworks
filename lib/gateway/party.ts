import { usdToLocal } from "@/lib/inventory/currency";

/** Gateway market currency for budget filters. */
export const GATEWAY_BUDGET_CURRENCY = "GBP";

/**
 * Builds the gateway `children` query value: comma-separated ages 0–17.
 * When only a count is known, defaults each child to age 8.
 */
export function childrenAgesParam(
  children: number | undefined,
  ages?: Array<number | string> | null,
): string | undefined {
  if (ages?.length) {
    const cleaned = ages
      .map((age) => {
        const n = typeof age === "number" ? age : Number.parseInt(String(age), 10);
        if (!Number.isFinite(n)) return null;
        return Math.max(0, Math.min(17, Math.round(n)));
      })
      .filter((n): n is number => n != null);
    if (cleaned.length) return cleaned.join(",");
  }
  const count = Math.max(0, Math.floor(children ?? 0));
  if (count <= 0) return undefined;
  return Array.from({ length: count }, () => 8).join(",");
}

/** Converts a USD trip-part cap into the gateway budget query value. */
export function budgetQueryValue(maxBudgetUsd?: number): number | undefined {
  if (!maxBudgetUsd || maxBudgetUsd <= 0) return undefined;
  return usdToLocal(maxBudgetUsd, GATEWAY_BUDGET_CURRENCY);
}

/** Takes the cheapest N priced items (already sorted ascending). */
export function takeCheapest<T>(
  priced: Array<{ item: T; price: number }>,
  limit: number,
  maxUsd?: number,
): T[] {
  const affordable =
    maxUsd && maxUsd > 0 ? priced.filter((p) => p.price <= maxUsd) : priced;
  const pool = (affordable.length ? affordable : priced).sort((a, b) => a.price - b.price);
  return pool.slice(0, Math.max(1, limit)).map((p) => p.item);
}

/**
 * Samples across the affordable price range so a higher budget surfaces
 * options near the new ceiling, not only the cheapest slice.
 */
export function takeSpread<T>(
  priced: Array<{ item: T; price: number }>,
  limit: number,
  maxUsd?: number,
): T[] {
  const affordable =
    maxUsd && maxUsd > 0 ? priced.filter((p) => p.price <= maxUsd) : priced;
  const pool = (affordable.length ? affordable : priced).sort((a, b) => a.price - b.price);
  const n = Math.max(1, Math.min(limit, pool.length));
  if (pool.length <= n) return pool.map((p) => p.item);
  const indexes = new Set<number>();
  for (let i = 0; i < n; i++) {
    indexes.add(Math.round((i * (pool.length - 1)) / (n - 1)));
  }
  return [...indexes]
    .sort((a, b) => a - b)
    .map((index) => pool[index].item);
}
