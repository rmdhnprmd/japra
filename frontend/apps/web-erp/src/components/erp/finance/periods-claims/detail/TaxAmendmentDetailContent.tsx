"use client";

import type { TaxAmendmentDetailDto } from "@japra/api-contract";
import { Receipt } from "lucide-react";
import { TaxAmendmentFilingForm } from "@/components/erp/finance/periods-claims/TaxAmendmentFilingForm";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentFinancialSummaryCard } from "@/components/erp/shared/documents/ErpDocumentFinancialSummaryCard";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export function buildTaxAmendmentMetaItems(
  record: TaxAmendmentDetailDto,
): ErpDocumentMetaItem[] {
  return [
    {
      label: "Tax Obligation",
      value: formatEnumLabel(record.tax_type),
      subvalue: record.branch_name ?? undefined,
    },
    {
      label: "Original Period",
      value: formatYearMonth(record.original_period_ym),
      subvalue: record.original_period_ym,
      mono: true,
    },
    {
      label: "Amended Return Period",
      value: record.amended_period_ym ? formatYearMonth(record.amended_period_ym) : "—",
      subvalue: record.amended_period_ym ?? undefined,
      mono: true,
    },
    {
      label: "DJP BPE Receipt",
      value: record.bpe_number ?? "Awaiting Filing",
      subvalue: record.filed_by_name ? `Filed by ${record.filed_by_name}` : undefined,
      mono: Boolean(record.bpe_number),
    },
  ];
}

export function TaxAmendmentDetailSidebar({ record }: { record: TaxAmendmentDetailDto }) {
  const entries: ErpDocumentAuditEntry[] = [
    {
      label: "Amendment Recorded",
      actor: "Tax Compliance Engine",
      timestamp: record.created_at,
    },
    ...(record.filed_at || record.filed_by_name
      ? [
          {
            label: "BPE Filed",
            actor: record.filed_by_name ?? "Filed",
            timestamp: record.filed_at,
            statusHint: record.bpe_number ?? undefined,
          },
        ]
      : []),
  ];

  return (
    <>
      <ErpDocumentFinancialSummaryCard
        title="SPT Pembetulan Summary"
        subtotal={record.dpp_amount}
        tax={record.tax_amount}
        total={record.dpp_amount + record.tax_amount}
        extraRows={[
          { label: "Tax Basis (DPP)", amount: record.dpp_amount, tone: "default" },
          { label: `${record.tax_type} Adjustment`, amount: record.tax_amount, tone: "emphasis" },
        ]}
      />
      <ErpDocumentAuditCard entries={entries} timeline={record.audit_timeline} />
    </>
  );
}

export function TaxAmendmentDetailContent({
  record,
  canFile,
  submitting,
  onFile,
}: {
  record: TaxAmendmentDetailDto;
  canFile: boolean;
  submitting: boolean;
  onFile: (bpeNumber: string, notes?: string) => Promise<void>;
}) {
  return (
    <div className="space-y-4">
      <ErpFormSectionCard
        icon={Receipt}
        title="Tax Adjustment Calculation"
        description="Official tax basis (DPP) and amendment amount recorded for this period."
        headerBorder={false}
      >
        <div className="mt-3 grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-line/80 bg-bg/60 px-3.5 py-2.5">
            <p className="text-muted">Tax Type</p>
            <p className="mt-1 font-semibold text-ink">{formatEnumLabel(record.tax_type)}</p>
          </div>
          <div className="rounded-xl border border-line/80 bg-bg/60 px-3.5 py-2.5">
            <p className="text-muted">Tax Basis (DPP)</p>
            <p className="mt-1 font-mono font-semibold text-ink">{formatIdr(record.dpp_amount)}</p>
          </div>
          <div className="rounded-xl border border-line/80 bg-bg/60 px-3.5 py-2.5">
            <p className="text-muted">Amended Tax</p>
            <p className="mt-1 font-mono font-semibold text-ink">{formatIdr(record.tax_amount)}</p>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-muted">
          Recorded on {formatDateId(record.created_at)}
          {record.branch_code ? ` · Branch ${record.branch_code}` : ""}.
        </p>
      </ErpFormSectionCard>

      {record.status !== "AMENDMENT_FILED" && canFile ? (
        <TaxAmendmentFilingForm recordId={record.id} submitting={submitting} onFile={onFile} />
      ) : null}

      {record.notes ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Amendment Notes
            </p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{record.notes}</p>
          </div>
        </ErpCallout>
      ) : null}
    </div>
  );
}
