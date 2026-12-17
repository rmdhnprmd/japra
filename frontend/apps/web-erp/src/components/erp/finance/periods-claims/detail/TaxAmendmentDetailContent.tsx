"use client";

import type { TaxAmendmentDetailDto } from "@japra/api-contract";
import { Calendar, FileCheck2, Receipt } from "lucide-react";
import { TaxAmendmentFilingForm } from "@/components/erp/finance/periods-claims/TaxAmendmentFilingForm";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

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
    <ErpDetailRail>
      <ErpDetailRailSection title="SPT Pembetulan Summary">
        <ErpDetailFinancialBlock
          totalLabel="Total (DPP + Tax)"
          total={record.dpp_amount + record.tax_amount}
          breakdownRows={[
            { label: "Tax Basis (DPP)", value: formatIdr(record.dpp_amount), mono: true },
            {
              label: `${record.tax_type} Adjustment`,
              value: formatIdr(record.tax_amount),
              mono: true,
              tone: "positive",
            },
          ]}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={entries}
          timeline={record.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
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
    <ErpSplitFormCanvas>
      <ErpSplitFormSection title="Tax Amendment Overview">
        <ErpDetailFieldGrid>
          <ErpDetailField icon={Receipt} label="Tax Obligation">
            <p>{formatEnumLabel(record.tax_type)}</p>
            {record.branch_name ? (
              <p className="mt-0.5 text-xs font-normal text-muted">{record.branch_name}</p>
            ) : null}
          </ErpDetailField>

          <ErpDetailField icon={Calendar} label="Original Period" mono>
            <p>{formatYearMonth(record.original_period_ym)}</p>
            <p className="mt-0.5 text-xs font-normal text-muted">{record.original_period_ym}</p>
          </ErpDetailField>

          <ErpDetailField icon={Calendar} label="Amended Return Period" mono>
            <p>{record.amended_period_ym ? formatYearMonth(record.amended_period_ym) : "—"}</p>
            {record.amended_period_ym ? (
              <p className="mt-0.5 text-xs font-normal text-muted">{record.amended_period_ym}</p>
            ) : null}
          </ErpDetailField>

          <ErpDetailField icon={FileCheck2} label="DJP BPE Receipt" mono={Boolean(record.bpe_number)}>
            <p>{record.bpe_number ?? "Awaiting Filing"}</p>
            {record.filed_by_name ? (
              <p className="mt-0.5 text-xs font-normal text-muted">
                Filed by {record.filed_by_name}
              </p>
            ) : null}
          </ErpDetailField>
        </ErpDetailFieldGrid>
      </ErpSplitFormSection>

      <ErpSplitFormSection title="Calculation & BPE Filing">
        <div className="space-y-4">
          <ErpFormSectionCard
            icon={Receipt}
            title="Tax Adjustment Calculation"
            description="Official tax basis (DPP) and amendment amount recorded for this period."
            headerBorder={false}
          >
            <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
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
      </ErpSplitFormSection>
    </ErpSplitFormCanvas>
  );
}
