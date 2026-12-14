"use client";

import { Upload } from "lucide-react";
import { useRef } from "react";
import {
  STATEMENT_DIRECTION_OPTIONS,
  parseStatementAmount,
  type StatementLineDraft,
} from "@/components/erp/finance/cash-bank/bankReconciliationFormUtils";
import {
  ErpAffixedInput,
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
  ErpLineItemsEditorShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

interface BankReconciliationLinesSectionProps {
  lines: StatementLineDraft[];
  submitting: boolean;
  onAddLine: () => void;
  onImportCsv: (file: File) => void;
  onUpdateLine: (key: string, patch: Partial<StatementLineDraft>) => void;
  onRemoveLine: (key: string) => void;
}

/**
 * Architectural multi-line bank statement entry editor inside ErpSplitFormCanvas.
 */
export function BankReconciliationLinesSection({
  lines,
  submitting,
  onAddLine,
  onImportCsv,
  onUpdateLine,
  onRemoveLine,
}: BankReconciliationLinesSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <ErpLineItemsEditorShell
      variant="sheet"
      title="Statement Lines"
      description="Record statement fees, interest, deposits, or withdrawals manually or import from CSV."
      addLabel="Add Statement Line"
      addDisabled={submitting}
      onAdd={onAddLine}
      extraHeaderActions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            aria-label="Import bank statement CSV"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) {
                onImportCsv(file);
              }
            }}
          />
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="lg"
            disabled={submitting}
            onClick={() => fileInputRef.current?.click()}
            className="shrink-0 bg-surface px-3"
          >
            <Upload className="size-3.5" aria-hidden />
            <span>Import CSV</span>
          </ErpButton>
        </>
      }
    >
      {lines.map((line, index) => {
        const parsedAmount = parseStatementAmount(line.amount);
        const lineTotal =
          parsedAmount !== null && parsedAmount > 0 ? parsedAmount : undefined;

        return (
          <ErpLineItemRowShell
            key={line.key}
            variant="sheet"
            itemLabel={`Line #${index + 1}`}
            headerMeta={
              <span className="font-mono text-[11px] text-muted">
                {line.direction === "DEBIT" ? "Outflow" : "Inflow"}
              </span>
            }
            lineTotal={lineTotal}
            canRemove={lines.length > 1}
            disabled={submitting}
            removeAriaLabel={`Remove statement line ${index + 1}`}
            removeTitle="Remove statement line"
            onRemove={() => onRemoveLine(line.key)}
          >
            <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
              <ErpFormField
                htmlFor={`rec-line-date-${line.key}`}
                label="Line Date"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-3"
              >
                <ErpInput
                  id={`rec-line-date-${line.key}`}
                  name={`rec_line_date_${line.key}`}
                  type="date"
                  required
                  disabled={submitting}
                  noMargin
                  value={line.line_date}
                  onChange={(e) =>
                    onUpdateLine(line.key, { line_date: e.target.value })
                  }
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`rec-line-dir-${line.key}`}
                label="Direction"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-5"
              >
                <ErpSegmentedControl
                  id={`rec-line-dir-${line.key}`}
                  ariaLabel={`Statement line ${index + 1} direction`}
                  size="sm"
                  options={STATEMENT_DIRECTION_OPTIONS}
                  value={line.direction}
                  onChange={(direction) =>
                    onUpdateLine(line.key, { direction })
                  }
                  disabled={submitting}
                  className="mt-1 h-9"
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`rec-line-amount-${line.key}`}
                label="Amount"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-4"
              >
                <ErpAffixedInput
                  id={`rec-line-amount-${line.key}`}
                  name={`rec_line_amount_${line.key}`}
                  type="number"
                  min="1"
                  step="1"
                  required
                  disabled={submitting}
                  placeholder="25000"
                  value={line.amount}
                  onChange={(e) =>
                    onUpdateLine(line.key, { amount: e.target.value })
                  }
                  prefix="Rp"
                  containerClassName="mt-1 h-9 gap-1.5 bg-surface border-line-strong/80 px-2.5 shadow-2xs"
                  inputClassName="text-[13px]"
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`rec-line-desc-${line.key}`}
                label="Description"
                required
                size="compact"
                labelTone="muted"
                className="sm:col-span-8"
              >
                <ErpInput
                  id={`rec-line-desc-${line.key}`}
                  name={`rec_line_desc_${line.key}`}
                  required
                  disabled={submitting}
                  maxLength={255}
                  noMargin
                  value={line.description}
                  onChange={(e) =>
                    onUpdateLine(line.key, { description: e.target.value })
                  }
                  placeholder="e.g., Monthly Bank Admin Fee or Interest Income"
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`rec-line-ref-${line.key}`}
                label="Reference No."
                size="compact"
                labelTone="muted"
                className="sm:col-span-4"
              >
                <ErpInput
                  id={`rec-line-ref-${line.key}`}
                  name={`rec_line_ref_${line.key}`}
                  disabled={submitting}
                  maxLength={120}
                  mono
                  noMargin
                  value={line.reference_no}
                  onChange={(e) =>
                    onUpdateLine(line.key, { reference_no: e.target.value })
                  }
                  placeholder="Optional ref"
                  className={ERP_SHEET_LINE_CONTROL_CLASS}
                />
              </ErpFormField>
            </div>
          </ErpLineItemRowShell>
        );
      })}
    </ErpLineItemsEditorShell>
  );
}
