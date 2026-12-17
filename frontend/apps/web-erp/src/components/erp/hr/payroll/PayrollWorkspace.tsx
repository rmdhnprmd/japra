"use client";

import { Plus, Settings2, Wallet } from "lucide-react";
import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import { PayrollBatchesList } from "@/components/erp/hr/payroll/PayrollBatchesList";
import { PayrollDisburseModal } from "@/components/erp/hr/payroll/PayrollDisburseModal";
import { PayrollRetryPayoutsModal } from "@/components/erp/hr/payroll/PayrollRetryPayoutsModal";
import { PayrollRunModal } from "@/components/erp/hr/payroll/PayrollRunModal";
import { PayrollStatutoryExportsCard } from "@/components/erp/hr/payroll/PayrollStatutoryExportsCard";
import { PayrollSummaryStrip } from "@/components/erp/hr/payroll/PayrollSummaryStrip";
import { usePayrollWorkspace } from "@/components/erp/hr/payroll/usePayrollWorkspace";
import {
  ErpButton,
  ErpCtaPillButton,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";

export function PayrollWorkspace() {
  const ws = usePayrollWorkspace();
  const { feedback, meta } = ws;
  const hasBatches = ws.batches.length > 0;
  const hasBlockedOrError = Boolean(feedback.errorMessage || feedback.blockPayload);

  return (
    <ErpListWorkspaceShell
      title="Payroll"
      description="Monthly payroll runs, PPh 21 & BPJS calculations, SoD verification, and bank disbursements."
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <ErpLinkButton href="/hr/payroll/settings" variant="secondary" size="sm">
            <Settings2 className="size-3.5" aria-hidden />
            <span>BPJS &amp; Tax Settings</span>
          </ErpLinkButton>
          {meta.can_draft ? (
            <ErpCtaPillButton onClick={ws.openRunModal}>
              <span>New Payroll Run</span>
            </ErpCtaPillButton>
          ) : null}
        </div>
      }
      subNav={<HrSubNav />}
      actionsPlacement="sheet"
      tabs={
        hasBatches
          ? {
              ariaLabel: "Filter payroll batches by workflow stage",
              activeKey: ws.activeTab,
              onChange: ws.setActiveTab,
              items: ws.tabItems,
            }
          : undefined
      }
      search={
        hasBatches
          ? {
              id: "payroll-search",
              name: "payroll-search",
              ariaLabel: "Search payroll batches or employees",
              value: ws.searchQuery,
              onChange: ws.setSearchQuery,
              placeholder: "Search batch, period, branch, or employee...",
              containerClassName: "sm:w-72",
            }
          : undefined
      }
      feedback={feedback}
      beforeContent={
        !ws.loading ? (
          <div className="space-y-5">
            {meta.bm_fallback_active ? (
              <ErpCallout tone="caution" className="p-3.5">
                Branch Manager fallback mode is active (no HR or Accountant in this branch).
                Drafts cover regular non-manager staff only; Executive and Owner compensation stays
                isolated.
              </ErpCallout>
            ) : null}

            {hasBatches ? <PayrollSummaryStrip summary={ws.summary} /> : null}

            <PayrollStatutoryExportsCard
              branchId={ws.branchParam}
              onNotice={feedback.setNotice}
              onError={feedback.setErrorMessage}
            />
          </div>
        ) : null
      }
      loading={ws.loading}
      loadingMessage="Loading payroll sub-batches..."
      overlays={
        <>
          <PayrollRunModal
            open={ws.runModalOpen}
            activeStaffCount={ws.activeStaffCount}
            branchId={ws.branchParam}
            isTa={ws.isTa}
            isBmFallback={meta.bm_fallback_active}
            submitting={ws.submitting}
            onClose={ws.closeRunModal}
            onGenerate={ws.handleGenerateRun}
          />

          <PayrollDisburseModal
            open={ws.disburseModal.open}
            batch={ws.disburseModal.target}
            accounts={ws.accounts}
            submitting={ws.submitting}
            onClose={ws.disburseModal.close}
            onExited={ws.disburseModal.clear}
            onConfirm={ws.handleDisburse}
          />

          <PayrollRetryPayoutsModal
            open={ws.retryModal.open}
            batch={ws.retryModal.target}
            submitting={ws.submitting}
            onClose={ws.retryModal.close}
            onExited={ws.retryModal.clear}
            onConfirm={ws.handleRetry}
          />
        </>
      }
    >
      {ws.periodGroups.length === 0 ? (
        hasBlockedOrError ? null : hasBatches ? (
          <ErpEmptyState
            icon={Wallet}
            title="No matching payroll batches"
            description="No sub-batches match your active stage filter or search query."
            actions={
              <ErpButton variant="secondary" size="sm" onClick={ws.clearFilters}>
                Clear filters
              </ErpButton>
            }
          />
        ) : (
          <ErpEmptyState
            icon={Wallet}
            title="No payroll runs yet"
            description="Start a monthly payroll run to auto-split Regular Staff, Executive Officer, and Owner sub-batches with PPh 21, BPJS, and PP 36/2021 shortage claim caps."
            actions={
              meta.can_draft ? (
                <ErpButton variant="cta" size="md" onClick={ws.openRunModal}>
                  <Plus className="size-3.5" aria-hidden />
                  <span>New Payroll Run</span>
                </ErpButton>
              ) : undefined
            }
          />
        )
      ) : (
        <PayrollBatchesList
          groups={ws.periodGroups}
          capabilities={meta}
          submitting={ws.submitting}
          isExpanded={ws.isBatchExpanded}
          onToggleExpand={ws.toggleExpanded}
          onSubmitForVerify={ws.handleSubmitBatch}
          onVerify={ws.handleVerifyBatch}
          onOpenDisburse={ws.disburseModal.openWith}
          onOpenRetry={ws.retryModal.openWith}
          onExportBankFile={ws.handleExportBankFile}
          onConfirmBankTransfer={ws.handleConfirmBankTransfer}
          onDownloadPayslip={ws.handleDownloadPayslip}
          onDistributePayslips={ws.handleDistributePayslips}
        />
      )}
    </ErpListWorkspaceShell>
  );
}
