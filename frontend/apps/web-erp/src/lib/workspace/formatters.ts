import { formatIdr } from "@japra/shared";

export { formatIdr };

export function formatCompactIdr(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  const fmt = (n: number) =>
    new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(n);

  if (abs >= 1_000_000_000_000) return `${sign}Rp ${fmt(abs / 1_000_000_000_000)} T`;
  if (abs >= 1_000_000_000) return `${sign}Rp ${fmt(abs / 1_000_000_000)} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${fmt(abs / 1_000_000)} jt`;
  if (abs >= 1_000) return `${sign}Rp ${fmt(abs / 1_000)} rb`;
  return formatIdr(value);
}

export function formatGroupedNumber(value: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value);
}

export function formatQty(value: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits }).format(value);
}

export function pluralize(
  count: number,
  singular: string,
  plural?: string,
): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export function formatDateTimeId(
  value: string | null | undefined,
  fallback = "—",
  timezone?: string | null,
): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;

  try {
    return new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: timezone || "Asia/Jakarta",
      timeZoneName: "short",
    }).format(date);
  } catch {
    return date.toLocaleString("en-US");
  }
}

export function formatDateId(value: string | null | undefined, fallback = "—"): string {
  if (!value) return fallback;
  return new Date(value).toLocaleDateString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * Formats a Date into `YYYY-MM-DD` inside the active workspace/branch IANA timezone
 * (defaults to `Asia/Jakarta` / WIB) so HTML date inputs never drift to UTC day boundaries.
 */
export function formatIsoDateInTimezone(date: Date, timezone?: string | null): string {
  const tz = timezone?.trim() || "Asia/Jakarta";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }
}

const SOD_PATH_LABELS: Record<string, string> = {
  PATH_1_STANDARD: "Path 1 · Standard (Accountant)",
  PATH_2_MANUAL_ACCOUNTANT: "Path 2 · Accountant Maker",
  PATH_3_NO_ACCOUNTANT: "Path 3 · No Accountant",
  PATH_4_SOLO_BM: "Path 4 · Solo BM Escalation",
};

const ENUM_EXACT_LABELS: Record<string, string> = {
  MANUFACTURING_BOM_WO: "Manufacturing BOM & WO",
  ASSET_MAINTENANCE: "Asset Maintenance",
  SALES_CHANNELS: "Sales Channels",
  HR_PAYROLL: "HR & Payroll",
  REOPENED_48H: "Reopened (48h)",
  MULTI_BRANCH: "Multi-Branch",
  CASH_BANK: "Cash & Bank",
  INTER_BRANCH: "Inter-Branch",
  REQUEST_CHANGES: "Changes Requested",
  PPH21: "PPh 21",
  PPH23: "PPh 23",
};

const ENUM_ACRONYM_TOKENS: Record<string, string> = {
  POS: "POS",
  CRM: "CRM",
  BOM: "BOM",
  WO: "WO",
  HR: "HR",
  SOD: "SoD",
  TA: "TA",
  BM: "BM",
  HQ: "HQ",
  PT: "PT",
  CV: "CV",
  UD: "UD",
  PPN: "PPN",
  PB1: "PB1",
  COA: "COA",
  GL: "GL",
  AP: "AP",
  AR: "AR",
  PO: "PO",
  SO: "SO",
  GRN: "GRN",
  DO: "DO",
  SLA: "SLA",
  QRIS: "QRIS",
  EDC: "EDC",
  VA: "VA",
  COD: "COD",
  OTP: "OTP",
  PIN: "PIN",
  BPE: "BPE",
  SPT: "SPT",
  DPP: "DPP",
  "48H": "48h",
};

export function formatEnumLabel(value: string | null | undefined, fallback = "—"): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  const upperKey = trimmed.toUpperCase();
  if (ENUM_EXACT_LABELS[upperKey]) return ENUM_EXACT_LABELS[upperKey];
  return trimmed
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => {
      const upperWord = word.toUpperCase();
      if (ENUM_ACRONYM_TOKENS[upperWord]) return ENUM_ACRONYM_TOKENS[upperWord];
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

const TAX_SCHEME_LABELS: Record<string, string> = {
  PPN: "PPN",
  PB1: "PB1",
  NONE: "Tax-Exempt",
};

export function formatTaxSchemeLabel(value: string | null | undefined, fallback = "—"): string {
  if (!value) return fallback;
  return TAX_SCHEME_LABELS[value.trim().toUpperCase()] ?? formatEnumLabel(value, fallback);
}

export function formatSodPathLabel(value: string | null | undefined, fallback = "—"): string {
  if (!value) return fallback;
  return SOD_PATH_LABELS[value] ?? formatEnumLabel(value, fallback);
}

/**
 * Extracts up to two uppercase initials from a tenant or user display name.
 */
export function extractInitials(
  name: string,
  options: { pairStrategy?: "first-second" | "first-last"; fallback?: string } = {},
): string {
  const { pairStrategy = "first-last", fallback = "JE" } = options;
  const trimmed = name.trim();
  const withoutLeadingTags = trimmed.replace(/^(?:\[[^\]]*\]\s*)+/, "");
  const source = withoutLeadingTags || trimmed;
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  const secondWord = pairStrategy === "first-second" ? words[1] : words[words.length - 1];
  return `${words[0][0]}${secondWord[0]}`.toUpperCase();
}
