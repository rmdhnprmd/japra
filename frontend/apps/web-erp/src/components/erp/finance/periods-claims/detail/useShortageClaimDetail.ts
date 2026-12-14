"use client";

import type { CashBankAccountDto, EmployeeShortageClaimDetailDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  deductShortageClaimPayroll,
  fetchShortageClaimDetail,
  requestShortageClaimWriteOff,
  settleShortageClaimCash,
} from "@/lib/workspace/workspaceClient";

export function useShortageClaimDetail(claimId: string) {
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);

  const fetcher = useCallback(async (id: string) => {
    const res = await fetchShortageClaimDetail(id);
    if (res.ok && res.data) {
      setAccounts(res.data.cash_bank_accounts);
    }
    return res;
  }, []);

  const detail = useErpDocumentDetail<EmployeeShortageClaimDetailDto>({
    documentId: claimId,
    fetcher,
    errorFallback: "Failed to load Employee Shortage Claim details.",
  });

  const isTenantAdmin = Boolean(detail.context?.user.is_tenant_admin);
  const isSelfEmployee = detail.data?.employee_user_id === detail.context?.user.id;
  const canResolveClaim = canOperationalMutate(
    detail.context,
    "finance.reconcile_bank",
    "finance.journal_create",
    "hr.payroll_draft",
    "hr.payroll_verify",
    "approvals.approve_level1",
  );

  async function handleCashSettlement(
    accountId: string,
    amount: number,
    receiptFile?: File | null,
  ) {
    await detail.runMutation(
      () =>
        settleShortageClaimCash(claimId, {
          cash_bank_account_id: accountId,
          amount,
          receipt_file: receiptFile,
        }),
      {
        errorFallback: "Failed to record cash settlement.",
        successNotice: "Cash settlement posted (Cash/Bank vs 1145).",
        onSuccess: detail.reload,
      },
    );
  }

  async function handlePayrollDeduction(grossSalary: number, autoCap: boolean) {
    await detail.runMutation(
      () =>
        deductShortageClaimPayroll(claimId, {
          monthly_gross_salary: grossSalary,
          auto_cap: autoCap,
        }),
      {
        errorFallback: "Failed to queue payroll deduction.",
        onSuccess: async (res) => {
          detail.feedback.setNotice(
            `Deducted ${formatIdr(res.data?.deducted_this_cycle ?? 0)}; carry-forward ${formatIdr(res.data?.carry_forward_balance ?? 0)}.`,
          );
          await detail.reload();
        },
      },
    );
  }

  async function handleRequestWriteOff(reason: string) {
    await detail.runMutation(() => requestShortageClaimWriteOff(claimId, { reason }), {
      errorFallback: "Failed to submit shortage write-off request.",
      successNotice: isTenantAdmin
        ? "Shortage claim write-off queued for TA PIN confirmation in Approval Inbox."
        : "Shortage claim write-off submitted to Tenant Admin Approval Inbox.",
      onSuccess: detail.reload,
    });
  }

  return {
    ...detail,
    accounts,
    isTenantAdmin,
    isSelfEmployee,
    canResolveClaim,
    handleCashSettlement,
    handlePayrollDeduction,
    handleRequestWriteOff,
  };
}
