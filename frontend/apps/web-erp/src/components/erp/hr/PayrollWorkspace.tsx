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
  const [disburseTarget, setDisburseTarget] = useState<PayrollBatchDto | null>(null);
  const [retryTarget, setRetryTarget] = useState<PayrollBatchDto | null>(null);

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
        handleApiError(pRes.data, "Akses payroll diblokir atau gagal memuat batch.");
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
      errorFallback: "Gagal membuat draf payroll run.",
      onSuccess: async (res) => {
        feedback.setNotice(
          `Berhasil membuat ${res.data?.data.length ?? 0} sub-batch payroll terpisah.`,
        );
        await reload();
      },
    });
  }

  async function handleSubmitBatch(batchId: string) {
    await runMutation(() => submitPayrollBatch(batchId, branchParam), {
      errorFallback: "Gagal mengirimkan batch payroll.",
      onSuccess: async (res) => {
        feedback.setNotice(`Batch dikirim (${res.data?.sod_routing ?? "OK"}).`);
        await reload();
      },
    });
  }

  async function handleVerifyBatch(batchId: string) {
    await runMutation(() => verifyPayrollBatch(batchId, branchParam, crypto.randomUUID()), {
      errorFallback: "Gagal memverifikasi batch payroll.",
      onSuccess: async () => {
        feedback.setNotice("Batch berhasil diverifikasi Akuntan & diteruskan ke Approval Inbox.");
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
    if (!disburseTarget) return;
    await runMutation(
      () => disbursePayrollBatch(disburseTarget.id, payload, crypto.randomUUID()),
      {
        errorFallback: "Gagal mencairkan batch payroll.",
        onSuccess: async (res) => {
          setDisburseTarget(null);
          feedback.setNotice(
            res.data?.data.status === "PARTIALLY_FAILED_DISBURSEMENT"
              ? "Pencairan selesai sebagian — item gagal dibalikkan otomatis ke akun 2120 untuk retry."
              : "Payroll berhasil dicairkan & jurnal akuntansi diposting.",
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
    if (!retryTarget) return;
    await runMutation(
      () => retryFailedPayrollPayouts(retryTarget.id, payload, crypto.randomUUID()),
      {
        errorFallback: "Gagal mengulang pencairan gagal.",
        onSuccess: async (res) => {
          setRetryTarget(null);
          feedback.setNotice(
            `${res.data?.retried_count ?? 0} item payout gagal berhasil dikirim ulang & dilunaskan.`,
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
        description="Auto-split Regular Staff, Executive Officer, & Owner Payroll dengan pemotongan Shortage Claim (PP 36/2021 ≤ 50%), 2-level SoD, dan External Auditor Oversight."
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
        <ErpStatusBox message="Memuat sub-batch payroll..." />
      ) : batches.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="Belum ada sub-batch payroll yang tersedia di cakupan peran Anda." />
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
              onOpenDisburse={setDisburseTarget}
              onOpenRetry={setRetryTarget}
            />
          ))}
        </div>
      )}

      {disburseTarget ? (
        <PayrollDisburseModal
          batch={disburseTarget}
          accounts={accounts}
          submitting={submitting}
          onClose={() => setDisburseTarget(null)}
          onConfirm={handleDisburse}
        />
      ) : null}

      {retryTarget ? (
        <PayrollRetryPayoutsModal
          batch={retryTarget}
          submitting={submitting}
          onClose={() => setRetryTarget(null)}
          onConfirm={handleRetry}
        />
      ) : null}
    </div>
  );
}
