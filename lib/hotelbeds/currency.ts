/**
 * Hotelbeds returns prices in the currency of the contract (usually EUR or GBP).
 * The planner works in USD, so we convert using fixed demo rates and keep the
 * original amount + currency so the UI can show the conversion honestly.
 */
const USD_PER_UNIT: Record<string, number> = {
  USD: 1,
  EUR: 1.08,
  GBP: 1.27,
  CHF: 1.13,
  AED: 0.27,
  THB: 0.029,
  JPY: 0.0064,
  MXN: 0.058,
  MAD: 0.1,
  IDR: 0.000063,
  HRK: 0.143,
  DKK: 0.145,
  SEK: 0.095,
  NOK: 0.092,
  CAD: 0.73,
  AUD: 0.66,
};

export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  CHF: "CHF ",
  AUD: "A$",
  CAD: "C$",
};

export type ConvertedPrice = {
  /** Whole-dollar USD price used by the planner. */
  price: number;
  originalPrice: number;
  currency: string;
};

export function convertToUsd(amount: number, currency: string | undefined): ConvertedPrice {
  const code = (currency ?? "USD").trim().toUpperCase() || "USD";
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const rate = USD_PER_UNIT[code];
  // Unknown currency: treat as USD rather than inventing a conversion.
  const usd = code === "USD" || rate === undefined ? safeAmount : safeAmount * rate;
  return {
    price: Math.max(1, Math.round(usd)),
    originalPrice: Math.round(safeAmount * 100) / 100,
    currency: code,
  };
}

/** Formats an original Hotelbeds amount, e.g. "€123.50". */
export function formatOriginalAmount(amount: number, currency: string | undefined): string {
  const code = (currency ?? "USD").toUpperCase();
  const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
  const rounded = Math.round(amount * 100) / 100;
  const text = Number.isInteger(rounded) ? rounded.toLocaleString("en-US") : rounded.toFixed(2);
  return `${symbol}${text}`;
}

/**
 * Converts a USD cap back to the Hotelbeds contract currency (EUR on the
 * evaluation account) so it can be sent as an API price filter.
 */
export function usdToLocal(usd: number, currency = "EUR"): number {
  const code = currency.toUpperCase();
  const rate = USD_PER_UNIT[code] ?? 1;
  return Math.max(1, Math.round(usd / rate));
}
