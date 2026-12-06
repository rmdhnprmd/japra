/**
 * Formats an ISO year-month string (e.g. "2026-12") into a human-readable month/year
 * label (e.g. "December 2026") anchored to Asia/Jakarta.
 */
export function formatYearMonth(value: string | null | undefined, fallback = "—"): string {
  if (!value) return fallback;
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value.trim());
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15));
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}
