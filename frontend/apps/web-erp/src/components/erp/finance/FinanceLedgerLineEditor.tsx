"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import type { FinanceLedgerLineDraft } from "@/components/erp/finance/useFinanceLedgerLines";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpLineItemRowShell } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

interface FinanceLedgerLineEditorProps {
  lines: FinanceLedgerLineDraft[];
  coas: CoaAccountDto[];
  minLines: number;
  idPrefix: string;
  disabled?: boolean;
  coaPlaceholder?: string;
  memoLabel?: string;
  memoPlaceholder?: string;
  onUpdateLine: (key: string, patch: Partial<FinanceLedgerLineDraft>) => void;
  onDebitChange: (key: string, value: string) => void;
  onCreditChange: (key: string, value: string) => void;
  onRemoveLine: (key: string) => void;
}

export function FinanceLedgerLineEditor({
  lines,
  coas,
  minLines,
  idPrefix,
  disabled = false,
  coaPlaceholder = "Select COA Account...",
  memoLabel = "Line Memo",
  memoPlaceholder = "Optional note for this line...",
  onUpdateLine,
  onDebitChange,
  onCreditChange,
  onRemoveLine,
}: FinanceLedgerLineEditorProps) {
  return (
    <div className="space-y-3">
      {lines.map((line, index) => (
        <ErpLineItemRowShell
          key={line.key}
          itemLabel={`Line #${index + 1}`}
          canRemove={lines.length > minLines}
          disabled={disabled}
          removeAriaLabel={`Remove line ${index + 1}`}
          removeTitle="Remove line"
          onRemove={() => onRemoveLine(line.key)}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <ErpFormField
              htmlFor={`${idPrefix}-coa-${line.key}`}
              label="COA Account"
              required
              className="sm:col-span-2 lg:col-span-6"
            >
              <ErpSelect
                id={`${idPrefix}-coa-${line.key}`}
                required
                value={line.coa_code}
                onChange={(e) =>
                  onUpdateLine(line.key, { coa_code: e.target.value })
                }
              >
                <option value="">{coaPlaceholder}</option>
                {coas.map((coa) => (
                  <option key={coa.id} value={coa.code}>
                    {coa.code} — {coa.name} ({coa.account_type})
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-debit-${line.key}`}
              label="Debit (IDR)"
              className="lg:col-span-3"
            >
              <ErpInput
                id={`${idPrefix}-debit-${line.key}`}
                type="number"
                min="0"
                step="1"
                mono
                placeholder="0"
                value={line.debit}
                onChange={(e) => onDebitChange(line.key, e.target.value)}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-credit-${line.key}`}
              label="Credit (IDR)"
              className="lg:col-span-3"
            >
              <ErpInput
                id={`${idPrefix}-credit-${line.key}`}
                type="number"
                min="0"
                step="1"
                mono
                placeholder="0"
                value={line.credit}
                onChange={(e) => onCreditChange(line.key, e.target.value)}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-memo-${line.key}`}
              label={memoLabel}
              className="sm:col-span-2 lg:col-span-12"
            >
              <ErpInput
                id={`${idPrefix}-memo-${line.key}`}
                maxLength={255}
                placeholder={memoPlaceholder}
                value={line.memo}
                onChange={(e) =>
                  onUpdateLine(line.key, { memo: e.target.value })
                }
              />
            </ErpFormField>
          </div>
        </ErpLineItemRowShell>
      ))}
    </div>
  );
}
