"use client";

import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import { PayrollBatchDetailCard } from "@/components/erp/hr/payroll/PayrollBatchDetailCard";
import { PayrollDisburseModal } from "@/components/erp/hr/payroll/PayrollDisburseModal";
import { PayrollRetryPayoutsModal } from "@/components/erp/hr/payroll/PayrollRetryPayoutsModal";
import { PayrollRunWizard } from "@/components/erp/hr/payroll/PayrollRunWizard";
import { usePayrollWorkspace } from "@/components/erp/hr/payroll/usePayrollWorkspace";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

export function PayrollWorkspace() {
  const ws = usePayrollWorkspace();
  const { feedback, meta } = ws;

  return (
    <ErpListWorkspaceShell
      title="Payroll Runs, PPh 21 / BPJS & XenPayouts"
      description="Auto-split Regular Staff, Executive Officer, and Owner payroll with PP 36/2021 shortage claim caps (≤ 50%), two-level SoD, and External Auditor sign-off."
      subNav={<HrSubNav />}
      feedback={feedback}
      beforeContent={
        meta.can_draft ? (
          <PayrollRunWizard
            employees={ws.employees}
            branchId={ws.branchParam}
            isTa={ws.isTa}
            isBmFallback={meta.bm_fallback_active}
            submitting={ws.submitting}
            onGenerate={ws.handleGenerateRun}
          />
        ) : null
      }
      loading={ws.loading}
      loadingMessage="Loading payroll sub-batches..."
      className="space-y-6"
      overlays={
        <>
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
      {ws.batches.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="No payroll sub-batches available for your role scope yet." />
        )
      ) : (
        <div className="space-y-4">
          {ws.batches.map((batch) => (
            <PayrollBatchDetailCard
              key={batch.id}
              batch={batch}
              canDraft={meta.can_draft}
              canVerify={meta.can_verify}
              canDisburse={meta.can_disburse}
              submitting={ws.submitting}
              onSubmitForVerify={ws.handleSubmitBatch}
              onVerify={ws.handleVerifyBatch}
              onOpenDisburse={ws.disburseModal.openWith}
              onOpenRetry={ws.retryModal.openWith}
            />
          ))}
        </div>
      )}
    </ErpListWorkspaceShell>
  );
}
