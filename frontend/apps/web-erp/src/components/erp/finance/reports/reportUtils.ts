import type { FinancialReportAccountRow } from "@japra/api-contract";
import {
  formatDateId,
  formatEnumLabel,
  formatIsoDateInTimezone,
} from "@/lib/workspace/formatters";

export type ReportTab = "TB" | "PL" | "BS" | "CF" | "GL" | "AR_AGING" | "AP_AGING";
export type ReportScopeMode = "CONTEXT" | "CONSOLIDATED";
export type DateRangePreset = "ALL" | "THIS_MONTH" | "LAST_MONTH" | "YTD";
export type AsOfDatePreset = "ALL" | "TODAY" | "LAST_MONTH_END";

export function isAsOfTab(tab: ReportTab): boolean {
  return tab === "BS" || tab === "AR_AGING" || tab === "AP_AGING";
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getTodayPartsInTimezone(timezone?: string | null): {
  year: number;
  month: number;
  day: number;
  iso: string;
} {
  const iso = formatIsoDateInTimezone(new Date(), timezone);
  return {
    year: Number(iso.slice(0, 4)),
    month: Number(iso.slice(5, 7)),
    day: Number(iso.slice(8, 10)),
    iso,
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getPreviousMonthBounds(year: number, month: number): {
  dateFrom: string;
  dateTo: string;
} {
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const lastDay = daysInMonth(prevYear, prevMonth);
  const ym = `${prevYear}-${pad2(prevMonth)}`;
  return {
    dateFrom: `${ym}-01`,
    dateTo: `${ym}-${pad2(lastDay)}`,
  };
}

/**
 * Validates optional ISO `YYYY-MM-DD` date strings used by report date filters.
 */
export function isValidFilterDate(value: string): boolean {
  if (value === "") return true;
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (year < 2000 || month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

/**
 * Combines branch name and scope label without repeating the scope suffix when already present.
 */
export function formatScopeTitle(
  branchName: string,
  viewScope: "CONSOLIDATED" | "BRANCH",
): string {
  const scopeLabel = formatEnumLabel(viewScope);
  if (branchName.toLowerCase().includes(scopeLabel.toLowerCase())) {
    return branchName;
  }
  return `${branchName} · ${scopeLabel}`;
}

/**
 * Formats the active date range or as-of cutoff into a concise statement subtitle.
 */
export function formatPeriodLabel(
  mode: "RANGE" | "AS_OF",
  dateFrom: string,
  dateTo: string,
  asOfDate: string,
): string {
  if (mode === "AS_OF") {
    return asOfDate ? `As of ${formatDateId(asOfDate)}` : "As of current posted ledger";
  }
  if (dateFrom && dateTo) {
    return `${formatDateId(dateFrom)} – ${formatDateId(dateTo)}`;
  }
  if (dateFrom) {
    return `From ${formatDateId(dateFrom)}`;
  }
  if (dateTo) {
    return `Up to ${formatDateId(dateTo)}`;
  }
  return "All posted periods";
}

/**
 * Formats a part-to-total ratio as a clean percentage string (e.g. `"24.5%"`).
 */
export function formatSharePercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  const pct = (part / total) * 100;
  const rounded = Math.abs(pct) >= 10 || Number.isInteger(pct)
    ? pct.toFixed(1).replace(/\.0$/, "")
    : pct.toFixed(1);
  return `${rounded}%`;
}

/**
 * Case-insensitive client-side filter over account rows by COA code or account name.
 */
export function filterAccountRows(
  rows: readonly FinancialReportAccountRow[],
  query: string,
): FinancialReportAccountRow[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return rows as FinancialReportAccountRow[];
  return rows.filter(
    (row) =>
      row.code.toLowerCase().includes(needle) ||
      row.name.toLowerCase().includes(needle),
  );
}

/**
 * Resolves a quick date-range preset in the workspace's IANA timezone.
 */
export function resolveDateRangePreset(
  preset: DateRangePreset,
  timezone?: string | null,
): { dateFrom: string; dateTo: string } {
  if (preset === "ALL") {
    return { dateFrom: "", dateTo: "" };
  }
  const today = getTodayPartsInTimezone(timezone);
  if (preset === "THIS_MONTH") {
    return {
      dateFrom: `${today.year}-${pad2(today.month)}-01`,
      dateTo: today.iso,
    };
  }
  if (preset === "LAST_MONTH") {
    return getPreviousMonthBounds(today.year, today.month);
  }
  return {
    dateFrom: `${today.year}-01-01`,
    dateTo: today.iso,
  };
}

/**
 * Resolves a quick as-of date preset in the workspace's IANA timezone.
 */
export function resolveAsOfPreset(
  preset: AsOfDatePreset,
  timezone?: string | null,
): string {
  if (preset === "ALL") return "";
  const today = getTodayPartsInTimezone(timezone);
  if (preset === "TODAY") return today.iso;
  return getPreviousMonthBounds(today.year, today.month).dateTo;
}

/**
 * Detects whether the current range inputs match a built-in date-range preset.
 */
export function detectActiveRangePreset(
  dateFrom: string,
  dateTo: string,
  timezone?: string | null,
): DateRangePreset | null {
  const presets: DateRangePreset[] = ["ALL", "THIS_MONTH", "LAST_MONTH", "YTD"];
  for (const preset of presets) {
    const resolved = resolveDateRangePreset(preset, timezone);
    if (resolved.dateFrom === dateFrom && resolved.dateTo === dateTo) {
      return preset;
    }
  }
  return null;
}

/**
 * Detects whether the current as-of input matches a built-in as-of preset.
 */
export function detectActiveAsOfPreset(
  asOfDate: string,
  timezone?: string | null,
): AsOfDatePreset | null {
  const presets: AsOfDatePreset[] = ["ALL", "TODAY", "LAST_MONTH_END"];
  for (const preset of presets) {
    if (resolveAsOfPreset(preset, timezone) === asOfDate) {
      return preset;
    }
  }
  return null;
}

function buildFinancialReportFilename(
  extension: "pdf" | "csv",
  tab: ReportTab,
  isConsolidated: boolean,
  branchName: string | undefined,
  dateFrom: string,
  dateTo: string,
  asOfDate: string,
  coaCode?: string,
): string {
  const reportSlug =
    tab === "TB"
      ? "trial-balance"
      : tab === "PL"
        ? "profit-loss"
        : tab === "BS"
          ? "balance-sheet"
          : tab === "CF"
            ? "cash-flow"
            : tab === "GL"
              ? `account-ledger${coaCode ? `-${coaCode}` : ""}`
              : tab === "AR_AGING"
                ? "ar-aging"
                : "ap-aging";
  const rawScope = isConsolidated
    ? "consolidated"
    : (branchName?.trim() || "branch");
  const scopeSlug =
    rawScope
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "branch";

  let periodSlug = "all-periods";
  if (isAsOfTab(tab)) {
    periodSlug = asOfDate ? `as-of-${asOfDate}` : "as-of-current";
  } else if (dateFrom && dateTo) {
    periodSlug = `${dateFrom}-to-${dateTo}`;
  } else if (dateFrom) {
    periodSlug = `from-${dateFrom}`;
  } else if (dateTo) {
    periodSlug = `up-to-${dateTo}`;
  }

  return `${reportSlug}-${scopeSlug}-${periodSlug}.${extension}`;
}

/**
 * Builds a clean, descriptive `.pdf` filename matching the active report tab, scope, and period.
 */
export function buildFinancialReportPdfFilename(
  tab: ReportTab,
  isConsolidated: boolean,
  branchName: string | undefined,
  dateFrom: string,
  dateTo: string,
  asOfDate: string,
  coaCode?: string,
): string {
  return buildFinancialReportFilename(
    "pdf",
    tab,
    isConsolidated,
    branchName,
    dateFrom,
    dateTo,
    asOfDate,
    coaCode,
  );
}

/**
 * Builds a clean, descriptive `.csv` filename matching the active report tab, scope, and period.
 */
export function buildFinancialReportCsvFilename(
  tab: ReportTab,
  isConsolidated: boolean,
  branchName: string | undefined,
  dateFrom: string,
  dateTo: string,
  asOfDate: string,
  coaCode?: string,
): string {
  return buildFinancialReportFilename(
    "csv",
    tab,
    isConsolidated,
    branchName,
    dateFrom,
    dateTo,
    asOfDate,
    coaCode,
  );
}
