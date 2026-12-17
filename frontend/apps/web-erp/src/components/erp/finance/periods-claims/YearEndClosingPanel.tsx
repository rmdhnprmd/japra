"use client";

import type {
  FiscalYearClosingDto,
  FiscalYearClosingPreviewDto,
} from "@japra/api-contract";
import { Building2, CalendarCheck, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { YearEndClosingPreviewCard } from "@/components/erp/finance/periods-claims/YearEndClosingPreviewCard";
import {
  ErpButton,
  ErpFormField,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";
import { previewFiscalYearClosing } from "@/lib/workspace/workspaceClient";

interface YearEndClosingPanelProps {
  branchParam?: string;
  closings: FiscalYearClosingDto[];
  canManageClosing: boolean;
  submitting: boolean;
  onExecuteClosing: (payload: {
    branch_id?: string;
    fiscal_year: number;
    notes?: string;
  }) => Promise<boolean>;
  onReverseClosing: (closingId: string, reason: string) => Promise<boolean>;
}

function buildYearOptions(): number[] {
  const current = new Date().getFullYear();
  return [current, current - 1, current - 2, current - 3, current - 4];
}

/**
 * Fiscal Year-End Closing workspace panel: live year closing preview, execution
 * confirmation modal, closing register history, and append-only reversal modal.
 */
export function YearEndClosingPanel({
  branchParam,
  closings,
  canManageClosing,
  submitting,
  onExecuteClosing,
  onReverseClosing,
}: YearEndClosingPanelProps) {
  const years = buildYearOptions();
  const [fiscalYear, setFiscalYear] = useState<number>(() => new Date().getFullYear() - 1);
  const [preview, setPreview] = useState<FiscalYearClosingPreviewDto | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<FiscalYearClosingDto | null>(null);
  const [reverseReason, setReverseReason] = useState("");

  const loadPreview = useCallback(
    async (isCurrent: () => boolean) => {
      if (!branchParam) {
        if (!isCurrent()) return;
        setPreview(null);
        setPreviewError(null);
        return;
      }
      setPreviewError(null);
      const res = await previewFiscalYearClosing({
        branch_id: branchParam,
        fiscal_year: fiscalYear,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setPreview(res.data.data);
      } else {
        setPreview(null);
        setPreviewError("Unable to load year-end closing preview.");
      }
    },
    [branchParam, fiscalYear],
  );

  const { loading: loadingPreview, reload: reloadPreview } = useErpAsyncLoad(loadPreview);

  async function handleConfirmExecute(e: React.FormEvent) {
    e.preventDefault();
    if (!branchParam) return;
    const ok = await onExecuteClosing({
      branch_id: branchParam,
      fiscal_year: fiscalYear,
      notes: notes.trim() || undefined,
    });
    if (ok) {
      setConfirmOpen(false);
      setNotes("");
      await reloadPreview();
    }
  }

  async function handleConfirmReverse(e: React.FormEvent) {
    e.preventDefault();
    if (!reverseTarget || reverseReason.trim().length < 5) return;
    const ok = await onReverseClosing(reverseTarget.id, reverseReason.trim());
    if (ok) {
      setReverseTarget(null);
      setReverseReason("");
      await reloadPreview();
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center gap-2.5">
          <CalendarCheck className="size-4 text-accent" aria-hidden />
          <div>
            <p className="text-xs font-semibold text-ink">Fiscal Year Selection</p>
            <p className="text-[11px] text-muted">
              Select a branch from the header scope and choose the fiscal year to close into Retained Earnings (3201).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ErpSelect
            id="year-end-fiscal-year"
            aria-label="Fiscal Year"
            sizeVariant="compact"
            noMargin
            value={String(fiscalYear)}
            onChange={(e) => setFiscalYear(Number(e.target.value))}
            className="w-32"
          >
            {years.map((yr) => (
              <option key={yr} value={String(yr)}>
                FY {yr}
              </option>
            ))}
          </ErpSelect>
          {branchParam ? (
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={loadingPreview}
              onClick={() => void reloadPreview()}
            >
              {loadingPreview ? "Loading..." : "Refresh Preview"}
            </ErpButton>
          ) : null}
        </div>
      </div>

      {!branchParam ? (
        <ErpEmptyState
          icon={Building2}
          title="Select a specific branch to preview Year-End Closing"
          description="Year-end closing journals are posted per branch. Switch the header branch scope to a specific branch to preview or execute FY closing."
        />
      ) : previewError ? (
        <div className="rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger-ink">
          {previewError}
        </div>
      ) : preview ? (
        <YearEndClosingPreviewCard
          preview={preview}
          canCloseAction={canManageClosing}
          submitting={submitting}
          notes={notes}
          onNotesChange={setNotes}
          onOpenConfirm={() => setConfirmOpen(true)}
        />
      ) : null}

      <section className="space-y-3" aria-labelledby="year-end-history-heading">
        <ErpSectionHeader
          id="year-end-history-heading"
          title="Fiscal Year Closing History"
          meta={`${closings.length} ${closings.length === 1 ? "record" : "records"}`}
        />

        <ErpTableShell
          scrollable={false}
          minWidthClassName="min-w-[820px] border-collapse"
          head={
            <tr>
              <th scope="col" className="px-4 py-3">Fiscal Year</th>
              <th scope="col" className="px-4 py-3">Branch</th>
              <th scope="col" className="px-4 py-3">Closing Journal</th>
              <th scope="col" className="px-4 py-3 text-right">Net Income</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3 text-right">Action</th>
            </tr>
          }
        >
          {closings.length === 0 ? (
            <ErpTableEmptyRow
              colSpan={6}
              message="No fiscal year-end closings executed yet."
            />
          ) : (
            closings.map((row) => (
              <tr key={row.id} className="hover:bg-surface-2/40">
                <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">
                  FY {row.fiscal_year}
                  {row.closing_date ? (
                    <span className="block font-sans text-[11px] font-normal text-muted">
                      {formatDateId(row.closing_date)}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-xs text-ink">{row.branch_name ?? "-"}</td>
                <td className="px-4 py-3 font-mono text-xs">
                  <Link href={`/finance/journals/${row.closing_journal_entry_id}`} className="font-semibold text-accent hover:underline">
                    {row.closing_journal_number ?? row.closing_journal_entry_id.slice(0, 8)}
                  </Link>
                  {row.reversal_journal_entry_id && row.reversal_journal_number ? (
                    <Link href={`/finance/journals/${row.reversal_journal_entry_id}`} className="block text-[11px] text-muted hover:underline">
                      Rev: {row.reversal_journal_number}
                    </Link>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-ink">
                  {formatIdr(row.net_income)}
                </td>
                <td className="px-4 py-3">
                  <ErpStatusBadge tone={row.status === "CLOSED" ? "mint" : "neutral"}>
                    {row.status}
                  </ErpStatusBadge>
                </td>
                <td className="px-4 py-3 text-right">
                  {row.status === "CLOSED" && canManageClosing ? (
                    <ErpButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      disabled={submitting}
                      onClick={() => setReverseTarget(row)}
                    >
                      <RotateCcw className="size-3" aria-hidden />
                      <span>Reverse</span>
                    </ErpButton>
                  ) : (
                    <span className="text-[11px] text-muted">
                      {row.reversed_by_name ?? row.closed_by_name ?? "—"}
                    </span>
                  )}
                </td>
              </tr>
            ))
          )}
        </ErpTableShell>
      </section>

      <ErpSheetModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        titleId="confirm-year-end-close-title"
        title={`Confirm FY ${fiscalYear} Year-End Closing`}
        subtitle="Posts an immutable YEAR_END_CLOSING journal transferring net profit/loss to Retained Earnings (3201). Historical P&L reports remain preserved."
        onSubmit={handleConfirmExecute}
        submitting={submitting}
        submitVariant="cta"
        submitLabel={submitting ? "Closing..." : `Close FY ${fiscalYear}`}
        panelClassName="w-full max-w-md"
        bodyClassName="px-5 py-5"
      >
        <p className="text-xs text-ink">
          Net Income of{" "}
          <span className="font-mono font-semibold">
            {formatIdr(preview?.summary.net_income ?? 0)}
          </span>{" "}
          will be transferred to Retained Earnings on{" "}
          <span className="font-mono font-semibold">
            {preview?.closing_date ?? `${fiscalYear}-12-31`}
          </span>
          .
        </p>
      </ErpSheetModal>

      <ErpSheetModal
        open={Boolean(reverseTarget)}
        onClose={() => {
          setReverseTarget(null);
          setReverseReason("");
        }}
        titleId="reverse-year-end-close-title"
        title={`Reverse FY ${reverseTarget?.fiscal_year ?? ""} Closing`}
        subtitle="Posts a contra YEAR_END_CLOSING_REVERSAL journal and reopens the fiscal year for adjustments."
        onSubmit={handleConfirmReverse}
        submitting={submitting}
        submitDisabled={reverseReason.trim().length < 5}
        submitVariant="danger"
        submitLabel={submitting ? "Reversing..." : "Confirm Reversal"}
        panelClassName="w-full max-w-md"
        bodyClassName="px-5 py-5"
      >
        <ErpFormField htmlFor="year-end-reverse-reason" label="Reversal Reason (min 5 chars)" required>
          <ErpTextarea
            id="year-end-reverse-reason"
            required
            rows={3}
            placeholder="e.g., Audit adjustment journal required for FY depreciation."
            value={reverseReason}
            disabled={submitting}
            onChange={(e) => setReverseReason(e.target.value)}
          />
        </ErpFormField>
      </ErpSheetModal>
    </div>
  );
}
