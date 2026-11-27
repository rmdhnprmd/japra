"use client";

import type { CashBankAccountDto, HrEmployeeDto, PayrollBatchDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import { PayrollBatchDetailCard } from "@/components/erp/hr/PayrollBatchDetailCard";
import { PayrollDisburseModal } from "@/components/erp/hr/PayrollDisburseModal";
import { PayrollRetryPayoutsModal } from "@/components/erp/hr/PayrollRetryPayoutsModal";
import { PayrollRunWizard } from "@/components/erp/hr/PayrollRunWizard";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { hasWorkspacePermission, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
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

export function PayrollWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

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

  const branchParam = resolveBranchParam(selectedScope);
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
    await runMutation(() => createPayrollRun(payload, idem), {
      errorFallback: "Failed to create payroll run draft.",
      onSuccess: async (res) => {
        feedback.setNotice(
          `Created ${res.data?.data.length ?? 0} payroll sub-batches.`,
        );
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
      onSuccess: async () => {
        feedback.setNotice("Accountant verified the batch and routed it to the Approval Inbox.");
        await reload();
      },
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

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Multi-Sub-Batch Payroll Engine"
        title="Payroll Runs, PPh 21 / BPJS & XenPayouts"
        description="Auto-split Regular Staff, Executive Officer, and Owner payroll with PP 36/2021 shortage claim caps (≤ 50%), two-level SoD, and External Auditor sign-off."
      />
      <HrSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {meta.can_draft ? (
        <PayrollRunWizard
          employees={employees}
          branchId={branchParam}
          isTa={isTa}
          isBmFallback={meta.bm_fallback_active}
          submitting={submitting}
          onGenerate={handleGenerateRun}
        />
      ) : null}

      {loading ? (
        <ErpStatusBox message="Loading payroll sub-batches..." />
      ) : batches.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="No payroll sub-batches available for your role scope yet." />
        )
      ) : (
        <div className="space-y-4">
          {batches.map((batch) => (
            <PayrollBatchDetailCard
              key={batch.id}
              batch={batch}
              canDraft={meta.can_draft}
              canVerify={meta.can_verify}
              canDisburse={meta.can_disburse}
              submitting={submitting}
              onSubmitForVerify={handleSubmitBatch}
              onVerify={handleVerifyBatch}
              onOpenDisburse={disburseModal.openWith}
              onOpenRetry={retryModal.openWith}
            />
          ))}
        </div>
      )}

      <PayrollDisburseModal
        open={disburseModal.open}
        batch={disburseModal.target}
        accounts={accounts}
        submitting={submitting}
        onClose={disburseModal.close}
        onExited={disburseModal.clear}
        onConfirm={handleDisburse}
      />

      <PayrollRetryPayoutsModal
        open={retryModal.open}
        batch={retryModal.target}
        submitting={submitting}
        onClose={retryModal.close}
        onExited={retryModal.clear}
        onConfirm={handleRetry}
      />
    </div>
  );
}
