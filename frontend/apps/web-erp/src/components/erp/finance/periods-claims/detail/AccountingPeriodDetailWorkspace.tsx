"use client";

import { Lock, Send } from "lucide-react";
import {
  AccountingPeriodDetailContent,
  AccountingPeriodDetailSidebar,
} from "@/components/erp/finance/periods-claims/detail/AccountingPeriodDetailContent";
import { useAccountingPeriodDetail } from "@/components/erp/finance/periods-claims/detail/useAccountingPeriodDetail";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import { PERIOD_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export function AccountingPeriodDetailWorkspace({ periodId }: { periodId: string }) {
  const {
    data: period,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    canDirectLock,
    canRequestLock,
    canRequestReopen,
    handleLock,
    handleRequestLock,
    handleRequestReopen,
  } = useAccountingPeriodDetail(periodId);

  const isLockable = Boolean(period && ["OPEN", "REOPENED_48H"].includes(period.status));

  return (
    <ErpSplitDetailShell
      backHref="/finance/periods"
      backLabel="Back to Accounting Periods"
      icon="finance"
      title={period ? formatYearMonth(period.period_year_month) : "Accounting Period Details"}
      statusBadge={
        period ? (
          <ErpStatusBadge tone={PERIOD_STATUS_TONES[period.status] ?? "surface"} mono={false}>
            {formatEnumLabel(period.status)}
          </ErpStatusBadge>
        ) : undefined
      }
      subtitle={
        period ? `${period.branch_name ?? "Branch"} · Period ${period.period_year_month}` : undefined
      }
      headerActions={
        isLockable && !period?.active_approval ? (
          <>
            {canDirectLock ? (
              <ErpButton
                type="button"
                size="sm"
                rounded="lg"
                disabled={submitting}
                onClick={() => void handleLock()}
                className="gap-1.5"
              >
                <Lock className="size-3.5" aria-hidden />
                <span>Lock Period (0-Override)</span>
              </ErpButton>
            ) : null}
            {canRequestLock ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                rounded="lg"
                disabled={submitting}
                onClick={() => void handleRequestLock()}
                className="gap-1.5"
              >
                <Send className="size-3.5" aria-hidden />
                <span>Request TA Lock (0-Acc)</span>
              </ErpButton>
            ) : null}
          </>
        ) : null
      }
      loading={loading}
      notFound={notFound}
      errorMessage={feedback.errorMessage}
      onDismissError={() => feedback.setErrorMessage(null)}
      notice={feedback.notice}
      onDismissNotice={() => feedback.setNotice(null)}
      blockPayload={feedback.blockPayload}
      onDismissBlock={() => feedback.setBlockPayload(null)}
      onRetry={() => {
        void reload();
      }}
      topBand={
        period?.trace ? <ErpDocumentTraceWidget trace={period.trace} variant="sheet" /> : null
      }
      mainCanvas={
        period ? (
          <AccountingPeriodDetailContent
            period={period}
            canRequestReopen={canRequestReopen}
            submitting={submitting}
            onRequestReopen={handleRequestReopen}
          />
        ) : null
      }
      dossierRail={period ? <AccountingPeriodDetailSidebar period={period} /> : null}
    />
  );
}
