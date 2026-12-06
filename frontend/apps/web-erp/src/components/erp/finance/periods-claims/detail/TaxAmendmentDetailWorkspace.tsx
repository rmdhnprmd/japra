"use client";

import { Download } from "lucide-react";
import {
  buildTaxAmendmentMetaItems,
  TaxAmendmentDetailContent,
  TaxAmendmentDetailSidebar,
} from "@/components/erp/finance/periods-claims/detail/TaxAmendmentDetailContent";
import { useTaxAmendmentDetail } from "@/components/erp/finance/periods-claims/detail/useTaxAmendmentDetail";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import { TAX_AMENDMENT_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpExternalLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export function TaxAmendmentDetailWorkspace({ recordId }: { recordId: string }) {
  const {
    data: record,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    canFile,
    handleFile,
  } = useTaxAmendmentDetail(recordId);

  return (
    <ErpDocumentDetailShell
      backHref="/finance/periods?tab=SPT"
      backLabel="Back to Tax Amendments"
      icon="finance"
      title={
        record
          ? `${formatEnumLabel(record.tax_type)} · ${formatYearMonth(record.original_period_ym)}`
          : "Tax Amendment Details"
      }
      statusBadge={
        record ? (
          <ErpStatusBadge tone={TAX_AMENDMENT_TONES[record.status] ?? "surface"} mono={false}>
            {formatEnumLabel(record.status)}
          </ErpStatusBadge>
        ) : undefined
      }
      subtitle={
        record
          ? `${record.branch_name ?? "Branch"}${record.amended_period_ym ? ` · Amended in ${formatYearMonth(record.amended_period_ym)}` : ""}`
          : undefined
      }
      headerActions={
        record ? (
          <ErpExternalLinkButton
            href={`/api/finance/tax-amendments/${record.id}/export`}
            variant="secondary"
            size="sm"
            rounded="lg"
            className="gap-1.5"
          >
            <Download className="size-3.5" aria-hidden />
            <span>Export CSV</span>
          </ErpExternalLinkButton>
        ) : null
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
      traceSlot={record ? <ErpDocumentTraceWidget trace={record.trace} /> : null}
      metadataItems={record ? buildTaxAmendmentMetaItems(record) : []}
      sidebar={record ? <TaxAmendmentDetailSidebar record={record} /> : null}
    >
      {record ? (
        <TaxAmendmentDetailContent
          record={record}
          canFile={canFile}
          submitting={submitting}
          onFile={handleFile}
        />
      ) : null}
    </ErpDocumentDetailShell>
  );
}
