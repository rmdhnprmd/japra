"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { FinanceLedgerLineEditor } from "@/components/erp/finance/FinanceLedgerLineEditor";
import {
  COA_ROUTES,
  pluralize,
} from "@/components/erp/finance/coa/coaUtils";
import {
  OPENING_BALANCE_CSV_SAMPLE,
  OPENING_BALANCE_EQUITY_CODE,
  OPENING_BALANCE_MIN_LINES,
  OPENING_BALANCE_MODE_OPTIONS,
  type OpeningBalanceInputMode,
} from "@/components/erp/finance/coa/openingBalanceFormUtils";
import type {
  FinanceLedgerLineDraft,
  FinanceLedgerTotals,
} from "@/components/erp/finance/useFinanceLedgerLines";
import {
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpLinkButton,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSegmentedControl } from "@/components/erp/shared/forms/ErpSegmentedControl";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface OpeningBalanceEntriesSectionProps {
  mode: OpeningBalanceInputMode;
  onModeChange: (mode: OpeningBalanceInputMode) => void;
  coas: CoaAccountDto[];
  lines: FinanceLedgerLineDraft[];
  totals: FinanceLedgerTotals;
  csvContent: string;
  csvRowCount: number;
  submitting: boolean;
  onCsvContentChange: (value: string) => void;
  onLoadCsvSample: () => void;
  onClearCsv: () => void;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<FinanceLedgerLineDraft>) => void;
  onDebitChange: (key: string, value: string) => void;
  onCreditChange: (key: string, value: string) => void;
  onRemoveLine: (key: string) => void;
}

/**
 * Architectural opening balance entries editor supporting structured manual lines
 * and bulk CSV import inside ErpSplitFormCanvas.
 */
export function OpeningBalanceEntriesSection({
  mode,
  onModeChange,
  coas,
  lines,
  totals,
  csvContent,
  csvRowCount,
  submitting,
  onCsvContentChange,
  onLoadCsvSample,
  onClearCsv,
  onAddLine,
  onUpdateLine,
  onDebitChange,
  onCreditChange,
  onRemoveLine,
}: OpeningBalanceEntriesSectionProps) {
  const hasAmounts = totals.debit > 0 || totals.credit > 0;

  return (
    <ErpSplitFormSection
      title="Opening Balance Entries"
      description="Enter individual account balances or switch to Bulk CSV import."
      actions={
        <ErpSegmentedControl
          size="sm"
          ariaLabel="Opening balance input mode"
          options={OPENING_BALANCE_MODE_OPTIONS}
          value={mode}
          onChange={onModeChange}
          disabled={submitting}
          className="w-52 shrink-0"
        />
      }
    >
      {mode === "manual" ? (
        <>
          {coas.length === 0 ? (
            <ErpCallout tone="warning" size="md" className="mb-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  No Chart of Accounts entries are available for the active branch
                  scope. Create at least one COA account before submitting manual
                  opening balance lines, or switch to Bulk CSV mode.
                </span>
                <ErpLinkButton href={COA_ROUTES.createAccount} size="sm">
                  <span>Create COA Account</span>
                </ErpLinkButton>
              </div>
            </ErpCallout>
          ) : null}

          <div className="divide-y divide-line/80">
            <FinanceLedgerLineEditor
              variant="sheet"
              lines={lines}
              coas={coas}
              minLines={OPENING_BALANCE_MIN_LINES}
              idPrefix="ob"
              disabled={submitting}
              coaPlaceholder="Select COA account..."
              memoLabel="Line Memo (Optional)"
              memoPlaceholder="Optional note for this account..."
              onUpdateLine={onUpdateLine}
              onDebitChange={onDebitChange}
              onCreditChange={onCreditChange}
              onRemoveLine={onRemoveLine}
            />
          </div>

          <div className="mt-4 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onAddLine}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong/70 py-2 text-xs font-medium text-muted transition hover:border-accent/60 hover:bg-bg/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Add Entry Line</span>
            </button>
          </div>

          {hasAmounts ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-xs text-muted">
              <span>
                Auto-offset to{" "}
                <span className="font-mono font-medium text-ink">
                  {OPENING_BALANCE_EQUITY_CODE} Opening Balance Equity
                </span>
              </span>
              {totals.offsetSide === "BALANCED" ? (
                <span className="font-mono font-semibold text-success tabular-nums">
                  Rp 0 (Balanced)
                </span>
              ) : (
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {totals.offsetSide === "CREDIT" ? "Cr" : "Dr"}{" "}
                  {formatIdr(totals.offsetAmount)}
                </span>
              )}
            </div>
          ) : null}
        </>
      ) : (
        <div className="space-y-4">
          <ErpFormField
            htmlFor="ob-csv-content"
            label="CSV Rows"
            required
            hint="Format: code,debit,credit,memo (one account per line). Header row is optional."
            labelAction={
              csvContent.trim() ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClearCsv}
                  className="cursor-pointer text-[11px] font-medium text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Clear
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onLoadCsvSample}
                  className="cursor-pointer text-[11px] font-medium text-accent transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Insert sample
                </button>
              )
            }
          >
            <ErpTextarea
              id="ob-csv-content"
              name="csv_content"
              rows={9}
              required
              noMargin
              disabled={submitting}
              value={csvContent}
              onChange={(e) => onCsvContentChange(e.target.value)}
              placeholder={OPENING_BALANCE_CSV_SAMPLE}
              className={cn(
                ERP_SPLIT_TEXTAREA_CLASS,
                "font-mono text-xs leading-relaxed",
              )}
            />
          </ErpFormField>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
            <span>
              Detected rows:{" "}
              <span className="font-mono font-semibold text-ink tabular-nums">
                {pluralize(csvRowCount, "data row")}
              </span>
            </span>
            <span>
              Net difference auto-offsets to{" "}
              <span className="font-mono font-medium text-ink">
                {OPENING_BALANCE_EQUITY_CODE}
              </span>
            </span>
          </div>
        </div>
      )}
    </ErpSplitFormSection>
  );
}
