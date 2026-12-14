"use client";

import type {
  InterbranchConsolidationReportDto,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { Building2, Download, Printer } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import {
  downloadConsolidationCsv,
  downloadConsolidationPdf,
  fetchConsolidationPdfBlob,
  fetchInterbranchConsolidation,
} from "@/lib/workspace/client/multiCurrencyClient";
import type { PdfBlobResult } from "@/lib/workspace/workspaceClient";
import { ConsolidationReportBody } from "./ConsolidationReportBody";

interface ConsolidationTabProps {
  currencies: TenantCurrencyRecord[];
  initialReport: InterbranchConsolidationReportDto | null;
  onError: (msg: string) => void;
}

export function ConsolidationTab({
  currencies,
  initialReport,
  onError,
}: ConsolidationTabProps) {
  const [overrideReport, setOverrideReport] = useState<{
    source: InterbranchConsolidationReportDto | null;
    data: InterbranchConsolidationReportDto;
  } | null>(null);
  const [currency, setCurrency] = useState(
    initialReport?.presentation_currency ?? "IDR",
  );
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const { submitting: loading, runAction } = useErpAsyncAction(onError);

  async function handleRun(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await runAction(
      () =>
        fetchInterbranchConsolidation({
          currency,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        }),
      {
        errorFallback: "Failed to generate consolidation report.",
        onSuccess: (next) => {
          setOverrideReport({ source: initialReport, data: next });
        },
      },
    );
  }

  const activeReport =
    overrideReport && overrideReport.source === initialReport
      ? overrideReport.data
      : initialReport;

  const activeCurrency = activeReport?.presentation_currency ?? currency;
  const activeDateFrom = activeReport?.date_from ?? (dateFrom || undefined);
  const activeDateTo = activeReport?.date_to ?? (dateTo || undefined);
  const pdfFilename = `interbranch-consolidation-${activeCurrency.toLowerCase()}.pdf`;

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      const res = await downloadConsolidationCsv({
        currency: activeCurrency,
        date_from: activeDateFrom ?? undefined,
        date_to: activeDateTo ?? undefined,
      });
      if (!res.ok) {
        onError(res.error ?? "Failed to export Consolidation CSV.");
      }
    } finally {
      setExportingCsv(false);
    }
  }

  const handleFetchPdfBlob = useCallback(
    async (signal?: AbortSignal): Promise<PdfBlobResult> =>
      fetchConsolidationPdfBlob(
        {
          currency: activeCurrency,
          date_from: activeDateFrom ?? undefined,
          date_to: activeDateTo ?? undefined,
        },
        signal,
      ),
    [activeCurrency, activeDateFrom, activeDateTo],
  );

  const handleDownloadPdf = useCallback(
    async () =>
      downloadConsolidationPdf(
        {
          currency: activeCurrency,
          date_from: activeDateFrom ?? undefined,
          date_to: activeDateTo ?? undefined,
        },
        pdfFilename,
      ),
    [activeCurrency, activeDateFrom, activeDateTo, pdfFilename],
  );

  return (
    <div className="space-y-8">
      <section
        className="space-y-4 border-b border-line pb-6"
        aria-labelledby="mc-consolidation-heading"
      >
        <ErpSectionHeader
          id="mc-consolidation-heading"
          title="Inter-branch consolidation"
          description="Translate multi-branch financial statements into a presentation currency and eliminate inter-branch clearing balances."
          actions={
            activeReport ? (
              <div className="flex flex-wrap items-center gap-2">
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="gap-1.5"
                  disabled={loading || exportingCsv}
                  onClick={() => void handleExportCsv()}
                >
                  <Download className="size-3.5" aria-hidden />
                  <span>{exportingCsv ? "Exporting..." : "Export CSV"}</span>
                </ErpButton>
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="gap-1.5"
                  disabled={loading}
                  onClick={() => setPrintOpen(true)}
                >
                  <Printer className="size-3.5" aria-hidden />
                  <span>Print PDF</span>
                </ErpButton>
              </div>
            ) : undefined
          }
        />

        <form
          onSubmit={handleRun}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <ErpFormField
            htmlFor="cons-currency"
            label="Presentation Currency"
            size="compact"
          >
            <ErpSelect
              id="cons-currency"
              name="presentation_currency"
              sizeVariant="compact"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {currencies.map((c) => (
                <option key={c.currency_code} value={c.currency_code}>
                  {c.currency_code} — {c.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="cons-date-from" label="From Date" size="compact">
            <ErpInput
              id="cons-date-from"
              name="date_from"
              type="date"
              sizeVariant="compact"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="cons-date-to" label="To Date" size="compact">
            <ErpInput
              id="cons-date-to"
              name="date_to"
              type="date"
              sizeVariant="compact"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </ErpFormField>

          <div className="flex items-end">
            <ErpButton
              type="submit"
              variant="cta"
              size="sm"
              fullWidth
              disabled={loading}
            >
              {loading ? "Translating..." : "Translate & Consolidate"}
            </ErpButton>
          </div>
        </form>
      </section>

      {activeReport ? (
        <ConsolidationReportBody report={activeReport} />
      ) : (
        <ErpEmptyState
          icon={Building2}
          title="No consolidation report generated"
          description="Select a presentation currency and optional date range above to translate and consolidate branch statements."
        />
      )}

      <ErpPrintPreviewModal
        open={printOpen}
        hasDocument={Boolean(activeReport)}
        documentKey={
          activeReport
            ? `consolidation:${activeCurrency}:${activeDateFrom ?? ""}:${activeDateTo ?? ""}`
            : ""
        }
        filename={pdfFilename}
        ariaLabel="Inter-branch Consolidation PDF preview"
        documentNumber={activeCurrency}
        title="Inter-branch Consolidation"
        subtitle={
          activeDateFrom || activeDateTo
            ? `${activeDateFrom ?? "Start"} to ${activeDateTo ?? "Today"}`
            : "All Periods"
        }
        fetchPdfBlob={handleFetchPdfBlob}
        onDownloadPdf={handleDownloadPdf}
        downloadFallbackError="Failed to load Inter-branch Consolidation PDF."
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
