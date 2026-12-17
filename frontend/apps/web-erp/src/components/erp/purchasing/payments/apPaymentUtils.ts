import type {
  ApPaymentContextOpenBillDto,
  ApPaymentType,
} from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

export type ApPaymentCreateMode = "settlement" | "deposit";

export type ApPaymentTabFilter =
  | "ALL"
  | "BILL_PAYMENT"
  | "MULTI_BILL"
  | "SUPPLIER_DEPOSIT"
  | "UNALLOCATED";

export type ApPaymentSortKey =
  | "number"
  | "date"
  | "supplier"
  | "paid"
  | "unallocated";

export interface ParsedBillAllocation {
  supplier_bill_id: string;
  bill_number: string;
  amount: number;
}

export function resolveApPaymentTypeBadge(type: ApPaymentType): {
  label: string;
  tone: ErpStatusBadgeTone;
} {
  switch (type) {
    case "SUPPLIER_DEPOSIT":
      return { label: "Supplier Deposit (DP)", tone: "lavender" };
    case "MULTI_BILL":
      return { label: "Multi-Bill", tone: "sky" };
    default:
      return { label: "Bill Payment", tone: "mint" };
  }
}

export function roundCurrency4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function todayInTimezone(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function parsePositiveAmount(raw: string): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? roundCurrency4(parsed) : 0;
}

export function computeParsedBillAllocations(
  mode: ApPaymentCreateMode,
  openBills: ReadonlyArray<ApPaymentContextOpenBillDto>,
  allocationsMap: Readonly<Record<string, string>>,
): ParsedBillAllocation[] {
  if (mode !== "settlement") return [];

  const list: ParsedBillAllocation[] = [];
  for (const bill of openBills) {
    const raw = allocationsMap[bill.id];
    if (!raw) continue;
    const amt = Number(raw);
    if (Number.isFinite(amt) && amt > 0) {
      list.push({
        supplier_bill_id: bill.id,
        bill_number: bill.bill_number,
        amount: roundCurrency4(amt),
      });
    }
  }
  return list;
}

export function computeFifoBillAllocations(
  paidAmount: number,
  openBills: ReadonlyArray<ApPaymentContextOpenBillDto>,
): Record<string, string> {
  if (paidAmount <= 0 || openBills.length === 0) return {};

  let budget = paidAmount;
  const next: Record<string, string> = {};
  for (const bill of openBills) {
    if (budget <= 0.0001) break;
    const take = Math.min(budget, bill.remaining_balance);
    if (take > 0.0001) {
      next[bill.id] = String(roundCurrency4(take));
      budget = roundCurrency4(budget - take);
    }
  }
  return next;
}

export function resolveApPaymentType(
  mode: ApPaymentCreateMode,
  parsedAllocationsCount: number,
): ApPaymentType {
  if (mode === "deposit" || parsedAllocationsCount === 0) {
    return "SUPPLIER_DEPOSIT";
  }
  if (parsedAllocationsCount >= 2) {
    return "MULTI_BILL";
  }
  return "BILL_PAYMENT";
}

export function deriveApPaymentTotals(params: {
  mode: ApPaymentCreateMode;
  paidAmountInput: string;
  openBills: ReadonlyArray<ApPaymentContextOpenBillDto>;
  allocationsMap: Readonly<Record<string, string>>;
  pphWithheldAmount?: number;
}) {
  const paidAmount = parsePositiveAmount(params.paidAmountInput);
  const pphWithheld = Math.max(0, roundCurrency4(params.pphWithheldAmount ?? 0));
  const grossSettlement = roundCurrency4(paidAmount + pphWithheld);
  const parsedAllocations = computeParsedBillAllocations(
    params.mode,
    params.openBills,
    params.allocationsMap,
  );
  const allocatedTotal = roundCurrency4(
    parsedAllocations.reduce((sum, row) => sum + row.amount, 0),
  );
  const unallocatedAmount = Math.max(0, roundCurrency4(grossSettlement - allocatedTotal));
  const allocationExceedsPayment =
    params.mode === "settlement" && allocatedTotal > grossSettlement + 0.0001;
  const hasBillExceedingBalance =
    params.mode === "settlement" &&
    params.openBills.some((bill) => {
      const val = Number(params.allocationsMap[bill.id] ?? "");
      return Number.isFinite(val) && val > bill.remaining_balance + 0.0001;
    });
  const needsOverpaymentConfirmation =
    params.mode === "settlement" &&
    parsedAllocations.length > 0 &&
    unallocatedAmount > 0.0001;
  const settlementWithoutAllocations =
    params.mode === "settlement" && parsedAllocations.length === 0;

  return {
    paidAmount,
    parsedAllocations,
    allocatedTotal,
    unallocatedAmount,
    allocationExceedsPayment,
    hasBillExceedingBalance,
    needsOverpaymentConfirmation,
    settlementWithoutAllocations,
  };
}
