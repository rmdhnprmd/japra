"use client";

import type { AccountingPeriodDetailDto } from "@japra/api-contract";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  fetchAccountingPeriodDetail,
  lockAccountingPeriod,
  requestAccountingPeriodLock,
  requestAccountingPeriodReopen,
} from "@/lib/workspace/workspaceClient";

export function useAccountingPeriodDetail(periodId: string) {
  const detail = useErpDocumentDetail<AccountingPeriodDetailDto>({
    documentId: periodId,
    fetcher: fetchAccountingPeriodDetail,
    errorFallback: "Failed to load Accounting Period details.",
  });

  const canDirectLock = canOperationalMutate(detail.context, "finance.period_lock");
  const canRequestLock = canOperationalMutate(
    detail.context,
    "finance.period_lock",
    "approvals.approve_level1",
  );
  const canRequestReopen = canOperationalMutate(
    detail.context,
    "finance.period_lock",
    "finance.journal_create",
    "approvals.approve_level1",
  );

  async function handleLock() {
    await detail.runMutation(() => lockAccountingPeriod(periodId), {
      errorFallback: "Failed to lock accounting period.",
      successNotice: "Period LOCKED cleanly after passing all 3 Pre-Lock Guards.",
      onSuccess: detail.reload,
    });
  }

  async function handleRequestLock() {
    await detail.runMutation(() => requestAccountingPeriodLock(periodId), {
      errorFallback: "Failed to submit period lock request.",
      successNotice: "Period Lock request submitted to Tenant Admin Approval Inbox.",
      onSuccess: detail.reload,
    });
  }

  async function handleRequestReopen(reason: string) {
    await detail.runMutation(() => requestAccountingPeriodReopen(periodId, { reason }), {
      errorFallback: "Failed to request period reopen.",
      onSuccess: async (res) => {
        detail.feedback.setNotice(
          res.data?.compliance_clearance_required
            ? "Reopen #3+ escalated to Platform Compliance SLA (PENDING_COMPLIANCE_CLEARANCE)."
            : "48h Reopen request submitted to Tenant Admin Online PIN Approval Inbox.",
        );
        await detail.reload();
      },
    });
  }

  return {
    ...detail,
    canDirectLock,
    canRequestLock,
    canRequestReopen,
    handleLock,
    handleRequestLock,
    handleRequestReopen,
  };
}
