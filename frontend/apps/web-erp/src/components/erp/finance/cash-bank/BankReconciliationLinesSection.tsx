"use client";

import { FileCheck2, Plus } from "lucide-react";
import type { StatementLineDraft } from "@/components/erp/finance/cash-bank/useCreateBankReconciliation";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpLineItemRowShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

interface BankReconciliationLinesSectionProps {
  lines: StatementLineDraft[];
  submitting: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<StatementLineDraft>) => void;
  onRemoveLine: (key: string) => void;
}

export function BankReconciliationLinesSection({
  lines,
  submitting,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: BankReconciliationLinesSectionProps) {
  return (
    <ErpFormSectionCard
      icon={FileCheck2}
      title="Statement Lines"
      description="Add bank statement entries (fees, interest, deposits, or withdrawals) to match against ledger entries."
      actions={
        <ErpButton
          type="button"
          variant="secondary"
          size="sm"
          onClick={onAddLine}
          disabled={submitting}
        >
          <Plus className="size-3.5" aria-hidden />
          <span>Add Line</span>
        </ErpButton>
      }
    >
      <div className="mt-4 space-y-3">
        {lines.map((line, index) => (
          <ErpLineItemRowShell
            key={line.key}
            itemLabel={`Line #${index + 1}`}
            canRemove={lines.length > 1}
            disabled={submitting}
            removeAriaLabel={`Remove statement line ${index + 1}`}
            removeTitle="Remove statement line"
            onRemove={() => onRemoveLine(line.key)}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <ErpFormField
                htmlFor={`rec-line-date-${line.key}`}
                label="Line Date"
                required
                className="lg:col-span-3"
              >
                <ErpInput
                  id={`rec-line-date-${line.key}`}
                  type="date"
                  required
                  value={line.line_date}
                  onChange={(e) =>
                    onUpdateLine(line.key, { line_date: e.target.value })
                  }
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`rec-line-dir-${line.key}`}
                label="Direction"
                required
                className="lg:col-span-5"
              >
                <ErpSelect
                  id={`rec-line-dir-${line.key}`}
                  value={line.direction}
                  onChange={(e) =>
                    onUpdateLine(line.key, {
                      direction: e.target.value as "DEBIT" | "CREDIT",
                    })
                  }
                >
                  <option value="DEBIT">DEBIT (Outflow / Fee)</option>
                  <option value="CREDIT">CREDIT (Inflow / Interest)</option>
                </ErpSelect>
              </ErpFormField>

              <ErpFormField
                htmlFor={`rec-line-amount-${line.key}`}
                label="Amount (IDR)"
                required
                className="lg:col-span-4"
              >
                <ErpInput
                  id={`rec-line-amount-${line.key}`}
                  type="number"
                  min="1"
                  step="1"
                  required
                  mono
                  value={line.amount}
                  onChange={(e) =>
                    onUpdateLine(line.key, { amount: e.target.value })
                  }
                  placeholder="e.g., 25000"
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`rec-line-ref-${line.key}`}
                label="Reference No."
                className="lg:col-span-4"
              >
                <ErpInput
                  id={`rec-line-ref-${line.key}`}
                  maxLength={120}
                  mono
                  value={line.reference_no}
                  onChange={(e) =>
                    onUpdateLine(line.key, { reference_no: e.target.value })
                  }
                  placeholder="Optional ref"
                />
              </ErpFormField>

              <ErpFormField
                htmlFor={`rec-line-desc-${line.key}`}
                label="Description"
                required
                className="sm:col-span-2 lg:col-span-8"
              >
                <ErpInput
                  id={`rec-line-desc-${line.key}`}
                  required
                  maxLength={255}
                  value={line.description}
                  onChange={(e) =>
                    onUpdateLine(line.key, { description: e.target.value })
                  }
                  placeholder="e.g., Monthly Bank Admin Fee or Interest Income"
                />
              </ErpFormField>
            </div>
          </ErpLineItemRowShell>
        ))}
      </div>
    </ErpFormSectionCard>
  );
}
