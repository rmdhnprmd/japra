"use client";

import type { ApBillDto, CashBankAccountDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import {
  useErpListFilter,
  type StatusLabelOption,
} from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  escalateVerifyBill,
  fetchApBills,
  payApBill,
  requestApEmergencySettlement,
  verifyBillThreeWay,
} from "@/lib/workspace/workspaceClient";

export type ApStatusFilter =
  | "ALL"
  | "PENDING_VERIFICATION"
  | "VERIFIED"
  | "APPROVED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "DRAFT"
  | "CANCELLED";

const AP_STATUS_TABS: ReadonlyArray<StatusLabelOption<ApStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "PENDING_VERIFICATION", label: "Pending Verification" },
  { key: "VERIFIED", label: "Verified" },
  { key: "APPROVED", label: "Approved" },
  { key: "PARTIALLY_PAID", label: "Partially Paid" },
  { key: "PAID", label: "Paid" },
  { key: "DRAFT", label: "Draft" },
  { key: "CANCELLED", label: "Cancelled" },
];

function matchesApBillSearch(bill: ApBillDto, query: string): boolean {
  if (bill.bill_number.toLowerCase().includes(query)) return true;
  if ((bill.supplier_name ?? "").toLowerCase().includes(query)) return true;
  if ((bill.po_number ?? "").toLowerCase().includes(query)) return true;
  if ((bill.vendor_invoice_no ?? "").toLowerCase().includes(query)) return true;
  if ((bill.tax_invoice_no ?? "").toLowerCase().includes(query)) return true;
  return bill.lines.some((line) => line.description.toLowerCase().includes(query));
}

/**
 * Coordinates AP bill loading, filtering, 3-way verification, and settlement mutations.
 */
export function useApWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [bills, setBills] = useState<ApBillDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);

  const filter = useErpListFilter(bills, AP_STATUS_TABS, matchesApBillSearch);

  const canVerify = hasWorkspacePermission(context, "purchasing.verify_3way");
  const canPay = hasWorkspacePermission(
    context,
    "purchasing.pay_bill",
    "finance.pay_disbursement",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchApBills(branchParam);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setBills(res.data.data);
        setAccounts(res.data.cash_bank_accounts);
      } else {
        handleApiError(res.data, "Failed to load AP bills.");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleVerify(billId: string) {
    await runMutation(() => verifyBillThreeWay(billId), {
      errorFallback: "3-Way Match verification failed.",
      onSuccess: async (res) => {
        feedback.setNotice(
          `3-Way Match verified (${res.data?.sod_path}) & AP accrual posted to GL.`,
        );
        await reload();
      },
    });
  }

  async function handleEscalateVerify(billId: string) {
    await runMutation(() => escalateVerifyBill(billId), {
      errorFallback: "Failed to escalate bill verification.",
      successNotice: "Supplier Bill escalated to Tenant Admin Approval Inbox (Path 4).",
      onSuccess: reload,
    });
  }

  async function handlePay(
    billId: string,
    payload: { amount?: number; cash_bank_account_id: string; transfer_reference: string },
  ) {
    return runMutation(() => payApBill(billId, payload), {
      errorFallback: "Failed to pay AP bill.",
      successNotice: "AP payment recorded & Cash/Bank journal posted (2101 -> Cash/Bank).",
      onSuccess: reload,
    });
  }

  async function handleRequestEmergencySettlement(bill: ApBillDto) {
    await runMutation(
      () => requestApEmergencySettlement(bill.id, { amount: bill.remaining_balance }),
      {
        errorFallback: "Failed to escalate AP emergency settlement.",
        successNotice: "Submitted to Tenant Admin Approval Inbox for Executive Emergency Settlement.",
        onSuccess: reload,
      },
    );
  }

  return {
    currentUserId: context?.user.id,
    feedback,
    loading,
    submitting,
    accounts,
    canVerify,
    canPay,
    filter,
    handleVerify,
    handleEscalateVerify,
    handlePay,
    handleRequestEmergencySettlement,
  };
}
