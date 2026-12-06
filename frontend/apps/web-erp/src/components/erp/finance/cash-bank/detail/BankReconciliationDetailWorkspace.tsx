"use client";

import {
  BankReconciliationDetailContent,
  BankReconciliationDetailSidebar,
  buildBankReconciliationMetaItems,
} from "@/components/erp/finance/cash-bank/detail/BankReconciliationDetailContent";
import { useBankReconciliationDetail } from "@/components/erp/finance/cash-bank/detail/useBankReconciliationDetail";
import { RECONCILIATION_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export function BankReconciliationDetailWorkspace({ recId }: { recId: string }) {
  const {
    data: rec,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    canMutate,
    handleCompleteMatch,
  } = useBankReconciliationDetail(recId);

  return (
    <ErpDocumentDetailShell
      backHref="/finance/cash-bank"
      backLabel="Back to Cash & Bank"
      icon="finance"
      title={rec ? rec.reconciliation_number : "Bank Reconciliation Details"}
      statusBadge={
        rec ? (
          <ErpStatusBadge tone={RECONCILIATION_STATUS_TONES[rec.status] ?? "surface"} mono={false}>
            {formatEnumLabel(rec.status)}
          </ErpStatusBadge>
        ) : undefined
      }
      subtitle={
        rec ? `${rec.account_name ?? "Bank Account"} · ${rec.branch_name ?? "Branch"}` : undefined
      }
      loading={loading}
      notFound={notFound}
      errorMessage={feedback.errorMessage}
      notice={feedback.notice}
      blockPayload={feedback.blockPayload}
      onDismissBlock={() => feedback.setBlockPayload(null)}
      onRetry={() => {
        void reload();
      }}
      traceSlot={rec ? <ErpDocumentTraceWidget trace={rec.trace} /> : null}
      metadataItems={rec ? buildBankReconciliationMetaItems(rec) : []}
      sidebar={rec ? <BankReconciliationDetailSidebar rec={rec} /> : null}
    >
      {rec ? (
        <BankReconciliationDetailContent
          rec={rec}
          canMutate={canMutate}
          submitting={submitting}
          onCompleteMatch={handleCompleteMatch}
        />
      ) : null}
    </ErpDocumentDetailShell>
  );
}
