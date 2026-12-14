"use client";

import {
  buildShortageClaimMetaItems,
  ShortageClaimDetailContent,
  ShortageClaimDetailSidebar,
} from "@/components/erp/finance/periods-claims/detail/ShortageClaimDetailContent";
import { useShortageClaimDetail } from "@/components/erp/finance/periods-claims/detail/useShortageClaimDetail";
import { CLAIM_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export function ShortageClaimDetailWorkspace({ claimId }: { claimId: string }) {
  const {
    data: claim,
    accounts,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    isTenantAdmin,
    isSelfEmployee,
    canResolveClaim,
    handleCashSettlement,
    handlePayrollDeduction,
    handleRequestWriteOff,
  } = useShortageClaimDetail(claimId);

  const claimCode = `CLM-${claimId.slice(0, 8).toUpperCase()}`;

  return (
    <ErpDocumentDetailShell
      backHref="/finance/periods?tab=CLAIMS"
      backLabel="Back to Shortage Claims"
      icon="finance"
      title={claim ? `${claimCode} · ${claim.employee_name ?? "Employee"}` : "Shortage Claim Details"}
      statusBadge={
        claim ? (
          <ErpStatusBadge tone={CLAIM_STATUS_TONES[claim.status] ?? "surface"} mono={false}>
            {formatEnumLabel(claim.status)}
          </ErpStatusBadge>
        ) : undefined
      }
      subtitle={
        claim ? `${formatEnumLabel(claim.source_type)} · ${claim.branch_name ?? "Branch"}` : undefined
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
      traceSlot={claim ? <ErpDocumentTraceWidget trace={claim.trace} /> : null}
      metadataItems={claim ? buildShortageClaimMetaItems(claim) : []}
      sidebar={claim ? <ShortageClaimDetailSidebar claim={claim} /> : null}
    >
      {claim ? (
        <ShortageClaimDetailContent
          claim={claim}
          branchAccounts={accounts}
          isTenantAdmin={isTenantAdmin}
          isSelfEmployee={isSelfEmployee}
          canResolveClaim={canResolveClaim}
          submitting={submitting}
          onCashSettlement={(_id, accountId, amount, receiptFile) =>
            handleCashSettlement(accountId, amount, receiptFile)
          }
          onPayrollDeduction={(_id, grossSalary, autoCap) =>
            handlePayrollDeduction(grossSalary, autoCap)
          }
          onRequestWriteOff={(_id, reason) => handleRequestWriteOff(reason)}
        />
      ) : null}
    </ErpDocumentDetailShell>
  );
}
