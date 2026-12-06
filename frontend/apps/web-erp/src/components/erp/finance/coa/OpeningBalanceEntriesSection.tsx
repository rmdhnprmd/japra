"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { FileSpreadsheet, Plus, Scale } from "lucide-react";
import { FinanceLedgerLineEditor } from "@/components/erp/finance/FinanceLedgerLineEditor";
import type {
  FinanceLedgerLineDraft,
  FinanceLedgerTotals,
} from "@/components/erp/finance/useFinanceLedgerLines";
import type { OpeningBalanceInputMode } from "@/components/erp/finance/coa/useCreateOpeningBalance";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpLinkButton,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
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
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<FinanceLedgerLineDraft>) => void;
  onDebitChange: (key: string, value: string) => void;
  onCreditChange: (key: string, value: string) => void;
  onRemoveLine: (key: string) => void;
}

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
  onAddLine,
  onUpdateLine,
  onDebitChange,
  onCreditChange,
  onRemoveLine,
}: OpeningBalanceEntriesSectionProps) {
  return (
    <ErpFormSectionCard
      icon={mode === "csv" ? FileSpreadsheet : Scale}
      title="Opening Balance Entries"
      description="Enter individual account balances or switch to Bulk CSV import."
      actions={
        <div className="flex flex-wrap items-center gap-1.5">
          <ErpButton
            type="button"
            variant={mode === "manual" ? "primary" : "secondary"}
            size="sm"
            onClick={() => onModeChange("manual")}
          >
            Manual Lines
          </ErpButton>
          <ErpButton
            type="button"
            variant={mode === "csv" ? "primary" : "secondary"}
            size="sm"
            onClick={() => onModeChange("csv")}
          >
            Bulk CSV
          </ErpButton>
        </div>
      }
    >
      {mode === "manual" ? (
        <>
          {coas.length === 0 ? (
            <div className="mt-4">
              <ErpCallout tone="warning" size="md">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>
                    No Chart of Accounts entries are available for the active branch
                    scope. Create at least one COA account before submitting manual
                    opening balance lines, or switch to Bulk CSV mode.
                  </span>
                  <ErpLinkButton href="/finance/coa/accounts/create" size="sm">
                    <span>Create COA Account</span>
                  </ErpLinkButton>
                </div>
              </ErpCallout>
            </div>
          ) : null}

          <div className="mt-4">
            <FinanceLedgerLineEditor
              lines={lines}
              coas={coas}
              minLines={1}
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

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onAddLine}
              disabled={submitting}
              className="gap-1.5"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Add Entry Line</span>
            </ErpButton>
            <p className="text-xs text-muted">
              Auto-offset to{" "}
              <span className="font-mono font-semibold text-ink">3999</span>:{" "}
              {totals.offsetSide === "BALANCED" ? (
                <span className="font-semibold text-success">Rp 0 (Balanced)</span>
              ) : (
                <span className="font-mono font-semibold text-ink">
                  {totals.offsetSide} {formatIdr(totals.offsetAmount)}
                </span>
              )}
            </p>
          </div>
        </>
      ) : (
        <div className="mt-4 space-y-3">
          <ErpFormField
            htmlFor="ob-csv-content"
            label="CSV Rows"
            required
            hint="Format: code,debit,credit,memo (one account per line)."
          >
            <ErpTextarea
              id="ob-csv-content"
              rows={8}
              required
              value={csvContent}
              onChange={(e) => onCsvContentChange(e.target.value)}
              placeholder={
                "code,debit,credit,memo\n1101,5000000,0,Opening Petty Cash\n1110,25000000,0,Opening Bank BCA"
              }
              className="font-mono text-xs"
            />
          </ErpFormField>
          <p className="text-xs text-muted">
            Detected CSV data rows:{" "}
            <span className="font-mono font-semibold text-ink">{csvRowCount}</span>
          </p>
        </div>
      )}
    </ErpFormSectionCard>
  );
}
