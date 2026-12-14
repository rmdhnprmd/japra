import type { ApBillDto } from "@japra/api-contract";
import type { StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { formatSodPathLabel } from "@/lib/workspace/formatters";

export type ApStatusFilter =
  | "ALL"
  | "OVERDUE"
  | "PENDING_VERIFICATION"
  | "VERIFIED"
  | "APPROVED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "DRAFT"
  | "CANCELLED";

export const AP_STATUS_TABS: ReadonlyArray<StatusLabelOption<ApStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "OVERDUE", label: "Overdue" },
  { key: "PENDING_VERIFICATION", label: "Pending Verification" },
  { key: "VERIFIED", label: "Verified" },
  { key: "APPROVED", label: "Approved" },
  { key: "PARTIALLY_PAID", label: "Partially Paid" },
  { key: "PAID", label: "Paid" },
  { key: "DRAFT", label: "Draft" },
  { key: "CANCELLED", label: "Cancelled" },
];

export type ApBillSortKey =
  | "bill_number"
  | "supplier"
  | "match"
  | "due_date"
  | "amount"
  | "status";

export const AP_SORT_DEFAULT_DIRS: Partial<Record<ApBillSortKey, ErpSortDir>> = {
  bill_number: "desc",
  supplier: "asc",
  match: "asc",
  due_date: "asc",
  amount: "desc",
  status: "asc",
};

const COMPACT_SOD_PATH_LABELS: Record<string, string> = {
  PATH_1_STANDARD: "Path 1 · Standard",
  PATH_2_MANUAL_ACCOUNTANT: "Path 2 · Accountant",
  PATH_3_NO_ACCOUNTANT: "Path 3 · No Acct",
  PATH_4_SOLO_BM: "Path 4 · Solo BM",
};

/**
 * Matches an AP bill against a lower-cased workspace search query.
 */
export function matchesApBillSearch(bill: ApBillDto, query: string): boolean {
  if (bill.bill_number.toLowerCase().includes(query)) return true;
  if ((bill.supplier_name ?? "").toLowerCase().includes(query)) return true;
  if ((bill.po_number ?? "").toLowerCase().includes(query)) return true;
  if ((bill.vendor_invoice_no ?? "").toLowerCase().includes(query)) return true;
  if ((bill.tax_invoice_no ?? "").toLowerCase().includes(query)) return true;
  if ((bill.branch_name ?? "").toLowerCase().includes(query)) return true;
  return bill.lines.some((line) => line.description.toLowerCase().includes(query));
}

function getMatchSortRank(bill: ApBillDto): number {
  if (!bill.three_way_match.is_po_linked) return 3;
  if (!bill.three_way_match.matched) return 0;
  if (bill.status === "DRAFT" || bill.status === "PENDING_VERIFICATION") return 1;
  return 2;
}

function compareNullableDates(a: string | null, b: string | null, dir: ErpSortDir): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const cmp = a.localeCompare(b);
  return dir === "asc" ? cmp : -cmp;
}

/**
 * Sorts AP bills according to the active table column and direction.
 */
export function sortApBills(
  bills: readonly ApBillDto[],
  sortKey: ApBillSortKey | null,
  sortDir: ErpSortDir,
): ApBillDto[] {
  if (!sortKey) return [...bills];
  const factor = sortDir === "asc" ? 1 : -1;

  return [...bills].sort((a, b) => {
    switch (sortKey) {
      case "bill_number":
        return a.bill_number.localeCompare(b.bill_number) * factor;
      case "supplier":
        return (a.supplier_name ?? "").localeCompare(b.supplier_name ?? "") * factor;
      case "match":
        return (getMatchSortRank(a) - getMatchSortRank(b)) * factor;
      case "due_date":
        return compareNullableDates(a.due_date, b.due_date, sortDir);
      case "amount":
        return (a.total_amount - b.total_amount) * factor;
      case "status":
        return a.status.localeCompare(b.status) * factor;
    }
  });
}

/**
 * Concise SoD path label for compact table cells and mobile cards.
 */
export function formatCompactSodPath(sodPath: string): string {
  return COMPACT_SOD_PATH_LABELS[sodPath] ?? formatSodPathLabel(sodPath);
}

/**
 * Formats the primary source & branch subtext for an AP bill row.
 */
export function formatApBillSourceMeta(bill: ApBillDto): string {
  const poLabel = bill.po_number
    ? bill.po_number.toUpperCase().startsWith("PO")
      ? bill.po_number
      : `PO ${bill.po_number}`
    : "Direct Bill";
  return bill.branch_name ? `${poLabel} · ${bill.branch_name}` : poLabel;
}

/**
 * Formats the vendor invoice / tax invoice reference for an AP bill row.
 */
export function formatApBillVendorRef(bill: ApBillDto): string {
  if (bill.vendor_invoice_no) return `Inv ${bill.vendor_invoice_no}`;
  if (bill.tax_invoice_no) return `Faktur ${bill.tax_invoice_no}`;
  return "No vendor ref";
}

/**
 * Summarizes line count and open AP balance for mobile cards and tooltips.
 */
export function formatApBillSummary(
  bill: ApBillDto,
  formatCurrency: (amount: number) => string,
): string {
  if (bill.status === "CANCELLED") return "Cancelled · No Open AP";
  if (bill.status === "DRAFT") return "Draft · Pending submission";
  if (bill.remaining_balance <= 0.01) {
    return `Settled · ${bill.lines.length} ${bill.lines.length === 1 ? "item" : "items"}`;
  }
  return `${bill.lines.length} ${bill.lines.length === 1 ? "item" : "items"} · Open AP ${formatCurrency(bill.remaining_balance)}`;
}

/**
 * Formats the registered supplier beneficiary bank account for AP disbursement displays.
 */
export function formatSupplierBeneficiaryAccount(
  bill: Pick<
    ApBillDto,
    "supplier_bank_code" | "supplier_bank_account_number" | "supplier_bank_account_holder"
  >,
): string | null {
  const accountNo = bill.supplier_bank_account_number?.trim();
  if (!accountNo) return null;
  const bankPrefix = bill.supplier_bank_code?.trim() ? `${bill.supplier_bank_code.trim()} · ` : "";
  const holderSuffix = bill.supplier_bank_account_holder?.trim()
    ? ` (${bill.supplier_bank_account_holder.trim()})`
    : "";
  return `${bankPrefix}${accountNo}${holderSuffix}`;
}

/**
 * Formats the standard header subtitle for the Finance AP Bill detail workspace.
 */
export function formatApBillHeaderSubtitle(
  bill: Pick<ApBillDto, "supplier_name" | "po_number">,
): string {
  const supplierName = bill.supplier_name?.trim() || "Supplier";
  const poPart = bill.po_number?.trim() ? `PO ${bill.po_number.trim()}` : "Direct Bill";
  return `${supplierName} · ${poPart}`;
}

export interface ApBillsSummary {
  totalCount: number;
  openCount: number;
  openBalance: number;
  payableCount: number;
  payableBalance: number;
  pendingVerificationCount: number;
  pendingVerificationBalance: number;
  overdueCount: number;
  overdueBalance: number;
  mismatchCount: number;
  mismatchBalance: number;
}

/**
 * Returns local calendar date formatted as YYYY-MM-DD to avoid UTC drift.
 */
export function getLocalTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns true when an active AP bill still carries an open balance past its due date.
 */
export function isApBillOverdue(
  bill: Pick<ApBillDto, "status" | "due_date" | "remaining_balance">,
  todayIso?: string,
): boolean {
  if (bill.status === "PAID" || bill.status === "CANCELLED" || bill.status === "DRAFT") {
    return false;
  }
  if (bill.remaining_balance <= 0.01) {
    return false;
  }
  if (bill.status === "OVERDUE") {
    return true;
  }
  if (!bill.due_date) {
    return false;
  }
  return bill.due_date.slice(0, 10) < (todayIso ?? getLocalTodayIso());
}

/**
 * Simple singular/plural helper for AP summary captions.
 */
export function pluralizeAp(count: number, singular: string, plural?: string): string {
  const word = count === 1 ? singular : (plural ?? `${singular}s`);
  return `${count} ${word}`;
}

/**
 * Aggregates branch-scoped AP bills into open payable exposure, verification queue,
 * overdue exposure, and 3-way match variance counts.
 */
export function summarizeApBills(
  bills: readonly ApBillDto[],
  todayIso?: string,
): ApBillsSummary {
  const resolvedToday = todayIso ?? getLocalTodayIso();
  const summary: ApBillsSummary = {
    totalCount: bills.length,
    openCount: 0,
    openBalance: 0,
    payableCount: 0,
    payableBalance: 0,
    pendingVerificationCount: 0,
    pendingVerificationBalance: 0,
    overdueCount: 0,
    overdueBalance: 0,
    mismatchCount: 0,
    mismatchBalance: 0,
  };

  for (const bill of bills) {
    const isActiveOpen =
      bill.status !== "CANCELLED" && bill.status !== "DRAFT" && bill.remaining_balance > 0.01;

    if (isActiveOpen) {
      summary.openCount += 1;
      summary.openBalance += bill.remaining_balance;

      if (bill.status !== "PENDING_VERIFICATION") {
        summary.payableCount += 1;
        summary.payableBalance += bill.remaining_balance;
      }
    }

    if (bill.status === "PENDING_VERIFICATION") {
      summary.pendingVerificationCount += 1;
      summary.pendingVerificationBalance +=
        bill.remaining_balance > 0.01 ? bill.remaining_balance : bill.total_amount;
    }

    if (isApBillOverdue(bill, resolvedToday)) {
      summary.overdueCount += 1;
      summary.overdueBalance += bill.remaining_balance;
    }

    if (
      bill.status !== "CANCELLED" &&
      bill.status !== "PAID" &&
      bill.remaining_balance > 0.01 &&
      bill.three_way_match.is_po_linked &&
      !bill.three_way_match.matched
    ) {
      summary.mismatchCount += 1;
      summary.mismatchBalance += bill.remaining_balance;
    }
  }

  return summary;
}
