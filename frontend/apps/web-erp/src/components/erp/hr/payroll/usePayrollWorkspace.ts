"use client";

import type { CashBankAccountDto, HrEmployeeDto, PayrollBatchDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  createPayrollRun,
  disbursePayrollBatch,
  fetchCashBankOverview,
  fetchHrStaff,
  fetchPayrollBatches,
  retryFailedPayrollPayouts,
  submitPayrollBatch,
  verifyPayrollBatch,
} from "@/lib/workspace/workspaceClient";

export function usePayrollWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [batches, setBatches] = useState<PayrollBatchDto[]>([]);
  const [employees, setEmployees] = useState<HrEmployeeDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [meta, setMeta] = useState({
    branch_has_hr_or_accountant: true,
    bm_fallback_active: false,
    can_draft: false,
    can_verify: false,
    can_disburse: false,
  });
  const disburseModal = useOverlayTarget<PayrollBatchDto>();
  const retryModal = useOverlayTarget<PayrollBatchDto>();

  const isTa = Boolean(context?.user.is_tenant_admin);
  const canLoadBank = hasWorkspacePermission(
    context,
    "finance.view",
    "finance.journal_create",
    "finance.reconcile_bank",
    "hr.payroll_disburse",
  );

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [pRes, sRes, cbRes] = await Promise.all([
        fetchPayrollBatches({ branch_id: branchParam }),
        fetchHrStaff(branchParam),
        canLoadBank ? fetchCashBankOverview(branchParam) : Promise.resolve(null),
      ]);
      if (!isCurrent()) return;
      if (!pRes.ok || !pRes.data) {
        handleApiError(pRes.data, "Payroll access blocked or batches failed to load.");
        setBatches([]);
        return;
      }
      setBatches(pRes.data.data);
      setMeta(pRes.data.meta);
      if (sRes.ok && sRes.data) {
        setEmployees(sRes.data.data);
      }
      if (cbRes?.ok && cbRes.data) {
        setAccounts(cbRes.data.accounts.filter((a) => a.is_active !== false));
      }
    },
    [branchParam, canLoadBank, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleGenerateRun(payload: {
    branch_id?: string;
    period_year_month: string;
    include_owner?: boolean;
    default_pph21_mode: "NET" | "GROSS_UP";
    auto_calculate_bpjs: boolean;
    auto_deduct_shortage_claims: boolean;
    auto_cap_shortage: boolean;
    notes?: string;
  }) {
    const idem = crypto.randomUUID();
    return runMutation(() => createPayrollRun(payload, idem), {
      errorFallback: "Failed to create payroll run draft.",
      onSuccess: async (res) => {
        feedback.setNotice(`Created ${res.data?.data.length ?? 0} payroll sub-batches.`);
        await reload();
      },
    });
  }

  async function handleSubmitBatch(batchId: string) {
    await runMutation(() => submitPayrollBatch(batchId, branchParam), {
      errorFallback: "Failed to submit payroll batch.",
      onSuccess: async (res) => {
        feedback.setNotice(`Batch submitted (${res.data?.sod_routing ?? "OK"}).`);
        await reload();
      },
    });
  }

  async function handleVerifyBatch(batchId: string) {
    await runMutation(() => verifyPayrollBatch(batchId, branchParam, crypto.randomUUID()), {
      errorFallback: "Failed to verify payroll batch.",
      successNotice: "Accountant verified the batch and routed it to the Approval Inbox.",
      onSuccess: reload,
    });
  }

  async function handleDisburse(payload: {
    cash_bank_account_id: string;
    posting_date?: string;
    payment_channel: "XENPAYOUTS" | "BANK_TRANSFER";
    failed_employee_ids?: string[];
  }) {
    if (!disburseModal.target) return;
    await runMutation(
      () => disbursePayrollBatch(disburseModal.target!.id, payload, crypto.randomUUID()),
      {
        errorFallback: "Failed to disburse payroll batch.",
        onSuccess: async (res) => {
          disburseModal.close();
          feedback.setNotice(
            res.data?.data.status === "PARTIALLY_FAILED_DISBURSEMENT"
              ? "Disbursement partially completed — failed items reversed to account 2120 for retry."
              : "Payroll disbursed and GL journal posted.",
          );
          await reload();
        },
      },
    );
  }

  async function handleRetry(payload: {
    updates: Array<{
      payout_item_id: string;
      bank_code: string;
      bank_account_number: string;
      bank_account_holder: string;
    }>;
  }) {
    if (!retryModal.target) return;
    await runMutation(
      () => retryFailedPayrollPayouts(retryModal.target!.id, payload, crypto.randomUUID()),
      {
        errorFallback: "Failed to retry failed payouts.",
        onSuccess: async (res) => {
          retryModal.close();
          feedback.setNotice(
            `Retried and settled ${res.data?.retried_count ?? 0} failed payout items.`,
          );
          await reload();
        },
      },
    );
  }

  return {
    feedback,
    submitting,
    loading,
    batches,
    employees,
    accounts,
    meta,
    branchParam,
    isTa,
    disburseModal,
    retryModal,
    handleGenerateRun,
    handleSubmitBatch,
    handleVerifyBatch,
    handleDisburse,
    handleRetry,
  };
}
