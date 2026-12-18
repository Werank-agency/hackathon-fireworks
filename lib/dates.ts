const DAY_MS = 24 * 60 * 60 * 1000;

function toUtcDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isValidISODate(value: string | undefined | null): value is string {
  return Boolean(value && toUtcDate(value));
}

function formatISO(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function todayISO(): string {
  return formatISO(new Date());
}

export function addDays(iso: string, days: number): string {
  const date = toUtcDate(iso);
  if (!date) return iso;
  return formatISO(new Date(date.getTime() + days * DAY_MS));
}

/** Default departure date used when the traveller has not picked one. */
export function defaultCheckIn(): string {
  return addDays(todayISO(), 30);
}

export function checkOutFor(checkIn: string, nights: number): string {
  const safeNights = Number.isFinite(nights) ? Math.max(1, Math.round(nights)) : 5;
  return addDays(isValidISODate(checkIn) ? checkIn : defaultCheckIn(), safeNights);
}

/** Returns a valid check-in date: today or later, falling back to the default. */
export function normalizeCheckIn(value: string | undefined | null): string {
  if (!isValidISODate(value)) return defaultCheckIn();
  return value < todayISO() ? defaultCheckIn() : value;
}

export function nightsBetween(checkIn: string, checkOut: string): number | null {
  const start = toUtcDate(checkIn);
  const end = toUtcDate(checkOut);
  if (!start || !end) return null;
  const nights = Math.round((end.getTime() - start.getTime()) / DAY_MS);
  return nights > 0 ? nights : null;
}

export function formatDateRange(checkIn: string, checkOut: string): string {
  const start = toUtcDate(checkIn);
  const end = toUtcDate(checkOut);
  if (!start || !end) return "";
  const fmt = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export function formatShortDate(iso: string): string {
  const date = toUtcDate(iso);
  if (!date) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
