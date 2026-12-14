"use client";

import type {
  SupplierBillDetailDto,
  SupplierCreditSourceDto,
  WorkspaceContextDto,
} from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  applySupplierCreditToBill,
  fetchSupplierCreditLedger,
} from "@/lib/workspace/workspaceClient";

export function useSupplierBillCredit({
  context,
  bill,
  outstanding,
  reloadBill,
  feedback,
  runMutation,
}: {
  context: WorkspaceContextDto | null;
  bill: SupplierBillDetailDto | null;
  outstanding: number;
  reloadBill: () => Promise<void>;
  feedback: ReturnType<typeof useErpFeedback>;
  runMutation: <T>(
    action: () => Promise<import("@/lib/apiClient").ApiResponse<T>>,
    options: {
      errorFallback: string;
      onSuccess?: (res: import("@/lib/apiClient").ApiResponse<T>) => Promise<void> | void;
    },
  ) => Promise<boolean>;
}) {
  const [creditState, setCreditState] = useState<{
    billId: string | null;
    availableCredit: number;
    creditSources: SupplierCreditSourceDto[];
  }>({ billId: null, availableCredit: 0, creditSources: [] });
  const [applyCreditOpen, setApplyCreditOpen] = useState(false);

  const canApply =
    canOperationalMutate(context, "purchasing.pay_bill") ||
    canOperationalMutate(context, "finance.pay_disbursement") ||
    canOperationalMutate(context, "approvals.approve_level1");

  const billId = bill?.id ?? null;
  const billSupplierId = bill?.supplier_id ?? null;
  const billBranchId = bill?.branch_id ?? null;
  const billStatus = bill?.status ?? null;
  const isEligibleBill =
    Boolean(billId && billSupplierId && billBranchId) &&
    (billStatus === "APPROVED" || billStatus === "PARTIALLY_PAID") &&
    outstanding > 0.0001;

  const refreshCredit = useCallback(async () => {
    if (!billId || !billSupplierId || !billBranchId || !isEligibleBill) return;
    const res = await fetchSupplierCreditLedger(billSupplierId, billBranchId);
    if (res.ok && res.data) {
      setCreditState({
        billId,
        availableCredit: res.data.data.available_credit_balance ?? 0,
        creditSources: res.data.data.sources ?? [],
      });
    }
  }, [billId, billSupplierId, billBranchId, isEligibleBill]);

  useEffect(() => {
    if (!billId || !billSupplierId || !billBranchId || !isEligibleBill) return;
    let active = true;
    async function load() {
      const res = await fetchSupplierCreditLedger(billSupplierId!, billBranchId!);
      if (active && res.ok && res.data) {
        setCreditState({
          billId,
          availableCredit: res.data.data.available_credit_balance ?? 0,
          creditSources: res.data.data.sources ?? [],
        });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [billId, billSupplierId, billBranchId, isEligibleBill]);

  async function handleApplyCredit(payload: {
    billId: string;
    branchId?: string;
    amount: number;
    applicationDate?: string;
    notes?: string;
  }): Promise<boolean> {
    return runMutation(
      () =>
        applySupplierCreditToBill(payload.billId, {
          branch_id: payload.branchId ?? billBranchId ?? undefined,
          amount: payload.amount,
          application_date: payload.applicationDate,
          notes: payload.notes,
        }),
      {
        errorFallback: "Failed to apply supplier credit.",
        onSuccess: async (res) => {
          const appNo = res.data?.application_number ?? "Credit";
          feedback.setNotice(
            `${appNo}: Applied ${formatIdr(payload.amount)} supplier credit to bill.`,
          );
          setApplyCreditOpen(false);
          await Promise.all([reloadBill(), refreshCredit()]);
        },
      },
    );
  }

  const matchesCurrent = Boolean(billId && creditState.billId === billId && isEligibleBill);

  return {
    canApply,
    isEligibleBill,
    availableCredit: matchesCurrent ? creditState.availableCredit : 0,
    creditSources: matchesCurrent ? creditState.creditSources : [],
    applyCreditOpen,
    setApplyCreditOpen,
    handleApplyCredit,
  };
}
