"use client";

import { FileCheck2, Plus, ReceiptText } from "lucide-react";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  isValidYearMonth,
  TAX_AMENDMENT_TYPE_META,
  type TaxAmendmentFormValues,
  type TaxAmendmentReadiness,
} from "@/components/erp/finance/periods-claims/taxAmendmentFormUtils";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface TaxAmendmentSummarySidebarProps {
  branchName: string;
  branchCode?: string | null;
  values: TaxAmendmentFormValues;
  parsedDpp: number | null;
  parsedTax: number | null;
  readiness: TaxAmendmentReadiness;
  submitting: boolean;
}

/**
 * Live sticky dossier rail previewing SPT Pembetulan classification, periods,
 * and tax base calculation before draft creation.
 */
export function TaxAmendmentSummarySidebar({
  branchName,
  branchCode,
  values,
  parsedDpp,
  parsedTax,
  readiness,
  submitting,
}: TaxAmendmentSummarySidebarProps) {
  const typeMeta = TAX_AMENDMENT_TYPE_META[values.taxType];
  const trimmedOrig = values.originalPeriod.trim();
  const trimmedAmended = values.amendedPeriod.trim();
  const origValid = isValidYearMonth(trimmedOrig);
  const amendedValid = isValidYearMonth(trimmedAmended);

  const entityName = origValid
    ? `${typeMeta.shortLabel} · ${formatYearMonth(trimmedOrig)}`
    : "";

  const subtitle = [
    branchCode || branchName || null,
    trimmedAmended && amendedValid
      ? `Amended ${formatYearMonth(trimmedAmended)}`
      : "Current Period",
  ]
    .filter(Boolean)
    .join(" · ");

  const effectiveRate =
    parsedDpp !== null && parsedDpp > 0 && parsedTax !== null
      ? `${((parsedTax / parsedDpp) * 100).toFixed(1)}%`
      : null;

  const rows: ErpDossierSpecRow[] = [
    {
      label: "Branch",
      value: branchName || "—",
    },
    {
      label: "Tax Type",
      value: typeMeta.label,
    },
    {
      label: "Original Period",
      value: origValid ? formatYearMonth(trimmedOrig) : "—",
    },
    {
      label: "Amended Period",
      value: trimmedAmended
        ? amendedValid
          ? formatYearMonth(trimmedAmended)
          : "Invalid format"
        : "Current Period",
    },
    {
      label: "Total (DPP + Tax)",
      value:
        parsedDpp !== null && parsedTax !== null
          ? formatIdr(parsedDpp + parsedTax)
          : "—",
      mono: true,
    },
  ];

  return (
    <ErpDossierRail
      leadingVisual={
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <ReceiptText className="size-4" strokeWidth={1.75} aria-hidden />
        </span>
      }
      entityName={entityName}
      untitledLabel="New Tax Amendment"
      subtitle={subtitle}
      statusLabel="Draft Readiness"
      ready={readiness.isReady}
      readyText="Ready to create"
      completedRequired={readiness.completedRequired}
      totalRequired={readiness.totalRequired}
      highlight={
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11.5px] font-medium text-muted">
              Amended Tax Amount
            </p>
            {effectiveRate ? (
              <ErpStatusBadge
                tone="surface"
                mono
                className="px-2 py-0.5 text-[10px]"
              >
                {effectiveRate}
              </ErpStatusBadge>
            ) : null}
          </div>
          <p
            className={cn(
              "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
              parsedTax !== null ? "text-ink" : "text-muted",
            )}
          >
            {parsedTax !== null ? formatIdr(parsedTax) : "—"}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            DPP Base:{" "}
            <span className="font-mono font-medium text-ink tabular-nums">
              {parsedDpp !== null ? formatIdr(parsedDpp) : "—"}
            </span>
          </p>
        </>
      }
      rows={rows}
      governanceNote={{
        icon: FileCheck2,
        title: "SPT Pembetulan Workflow",
        description:
          "Drafted records can be exported to CSV for DJP e-Faktur / Coretax reporting and marked as filed once the official BPE receipt number is issued.",
      }}
      submitAction={
        <ErpButton
          type="submit"
          variant="primary"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting}
          className="gap-2"
        >
          <Plus className="size-4" aria-hidden />
          <span>
            {submitting ? "Creating Draft..." : "Create Tax Amendment Draft"}
          </span>
        </ErpButton>
      }
      cancelHref="/finance/periods?tab=SPT"
      cancelLabel="Discard & Return to Tax Amendments"
    />
  );
}
