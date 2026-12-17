"use client";

import type {
  BankExportFormat,
  CashBankAccountDto,
  HrEmployeeDto,
  PayrollBatchDto,
  PayrollDisburseChannel,
  PayrollRunType,
  PayslipPasswordMode,
  Pph21Mode,
} from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import type { ErpButtonTabItem } from "@/components/erp/shared/navigation/ErpTabBar";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  confirmBankPayrollTransfer,
  createPayrollRun,
  disbursePayrollBatch,
  distributeBatchPayslips,
  downloadPayrollBankExport,
  downloadPayrollPayslipPdf,
  fetchCashBankOverview,
  fetchHrStaff,
  fetchPayrollBatches,
  retryFailedPayrollPayouts,
  submitPayrollBatch,
  verifyPayrollBatch,
} from "@/lib/workspace/workspaceClient";
import {
  filterPayrollBatches,
  groupBatchesByPeriod,
  summarizePayrollBatches,
  type PayrollFilterTab,
} from "./payrollUtils";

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

  const [runModalOpen, setRunModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PayrollFilterTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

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

  const openRunModal = useCallback(() => setRunModalOpen(true), []);
  const closeRunModal = useCallback(() => setRunModalOpen(false), []);

  const toggleExpanded = useCallback((batchId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [batchId]: !(prev[batchId] ?? false),
    }));
  }, []);

  const isBatchExpanded = useCallback(
    (batchId: string) => {
      if (batchId in expandedIds) {
        return expandedIds[batchId];
      }
      return batches.length === 1 && batches[0]?.id === batchId;
    },
    [batches, expandedIds],
  );

  const clearFilters = useCallback(() => {
    setActiveTab("ALL");
    setSearchQuery("");
  }, []);

  const summary = useMemo(() => summarizePayrollBatches(batches, meta), [batches, meta]);

  const filteredBatches = useMemo(
    () =>
      filterPayrollBatches(batches, {
        tab: activeTab,
        query: searchQuery,
        meta,
      }),
    [batches, activeTab, searchQuery, meta],
  );

  const periodGroups = useMemo(() => groupBatchesByPeriod(filteredBatches), [filteredBatches]);

  const activeStaffCount = useMemo(
    () => employees.filter((employee) => employee.status === "ACTIVE").length,
    [employees],
  );

  const tabItems = useMemo<ReadonlyArray<ErpButtonTabItem<PayrollFilterTab>>>(
    () => [
      { key: "ALL", label: "All", count: summary.totalBatches },
      { key: "ACTION_REQUIRED", label: "Action Needed", count: summary.actionRequiredCount },
      { key: "IN_REVIEW", label: "In Review", count: summary.inReviewCount },
      { key: "DISBURSED", label: "Disbursed", count: summary.disbursedCount },
    ],
    [summary],
  );

  async function handleGenerateRun(payload: {
    branch_id?: string;
    period_year_month: string;
    run_type?: PayrollRunType;
    thr_holiday_date?: string;
    include_owner?: boolean;
    default_pph21_mode: Pph21Mode;
    auto_calculate_bpjs: boolean;
    auto_deduct_shortage_claims: boolean;
    auto_cap_shortage: boolean;
    notes?: string;
  }) {
    const idem = crypto.randomUUID();
    return runMutation(() => createPayrollRun(payload, idem), {
      errorFallback: "Failed to create payroll run draft.",
      onSuccess: async (res) => {
        setRunModalOpen(false);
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
    payment_channel: PayrollDisburseChannel;
    bank_export_format?: BankExportFormat;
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
              ? "Disbursement partially failed — failed items reversed to account 2120 for retry."
              : payload.payment_channel === "BANK_FILE_EXPORT"
                ? "Payout staged for Indonesian bank mass transfer export & GL posted."
                : "Payroll disbursed and GL journal posted.",
          );
          await reload();
        },
      },
    );
  }

  async function handleExportBankFile(batchId: string, format: BankExportFormat) {
    const res = await downloadPayrollBankExport(batchId, format);
    if (!res.ok) {
      feedback.setErrorMessage(res.error ?? "Failed to download bank mass transfer file.");
      return;
    }
    feedback.setNotice(`Exported ${format} mass transfer CSV file.`);
    await reload();
  }

  async function handleConfirmBankTransfer(batchId: string, reference?: string) {
    await runMutation(
      () =>
        confirmBankPayrollTransfer(
          batchId,
          reference ? { manual_transfer_reference: reference } : {},
          crypto.randomUUID(),
        ),
      {
        errorFallback: "Failed to confirm manual bank transfer settlement.",
        successNotice: "Bank transfer execution confirmed and payout statuses updated.",
        onSuccess: reload,
      },
    );
  }

  async function handleDownloadPayslip(batchId: string, item: PayrollBatchDto["items"][number]) {
    const safeCode = (item.employee_code ?? item.employee_id).toLowerCase();
    const res = await downloadPayrollPayslipPdf(batchId, item.id, `payslip-${safeCode}.pdf`);
    if (!res.ok) {
      feedback.setErrorMessage(res.error ?? "Failed to download payslip PDF.");
      return;
    }
    feedback.setNotice(`Downloaded payslip PDF for ${item.employee_name ?? item.employee_id}.`);
  }

  async function handleDistributePayslips(
    batchId: string,
    payload: {
      channels: Array<"EMAIL" | "WHATSAPP">;
      force_resend?: boolean;
      password_mode?: PayslipPasswordMode;
    },
  ) {
    await runMutation(() => distributeBatchPayslips(batchId, payload, crypto.randomUUID()), {
      errorFallback: "Failed to distribute payslips.",
      onSuccess: async (res) => {
        const summary = res.data?.summary;
        feedback.setNotice(
          summary
            ? `Payslip dispatch complete: ${summary.sent} sent, ${summary.failed} failed.`
            : "Payslip distribution dispatched.",
        );
        await reload();
      },
    });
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
    filteredBatches,
    periodGroups,
    employees,
    activeStaffCount,
    accounts,
    meta,
    summary,
    tabItems,
    activeTab,
    setActiveTab,
    searchQuery,
    setSearchQuery,
    clearFilters,
    branchParam,
    isTa,
    runModalOpen,
    openRunModal,
    closeRunModal,
    isBatchExpanded,
    toggleExpanded,
    disburseModal,
    retryModal,
    handleGenerateRun,
    handleSubmitBatch,
    handleVerifyBatch,
    handleDisburse,
    handleRetry,
    handleExportBankFile,
    handleConfirmBankTransfer,
    handleDownloadPayslip,
    handleDistributePayslips,
  };
}
