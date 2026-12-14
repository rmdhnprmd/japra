"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { useMemo } from "react";
import type { FinanceLedgerLineDraft } from "@/components/erp/finance/useFinanceLedgerLines";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

interface FinanceLedgerLineEditorProps {
  lines: FinanceLedgerLineDraft[];
  coas: CoaAccountDto[];
  minLines: number;
  idPrefix: string;
  variant?: "card" | "sheet";
  disabled?: boolean;
  coaPlaceholder?: string;
  memoLabel?: string;
  memoPlaceholder?: string;
  autoBalanceSide?: "DEBIT" | "CREDIT" | "BALANCED";
  autoBalanceAmount?: number;
  onAutoBalanceLine?: (key: string) => void;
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
  variant = "card",
  disabled = false,
  coaPlaceholder = "Select COA Account...",
  memoLabel = "Line Memo",
  memoPlaceholder = "Optional note for this line...",
  autoBalanceSide,
  autoBalanceAmount = 0,
  onAutoBalanceLine,
  onUpdateLine,
  onDebitChange,
  onCreditChange,
  onRemoveLine,
}: FinanceLedgerLineEditorProps) {
  const coaByCode = useMemo(
    () => new Map(coas.map((coa) => [coa.code, coa])),
    [coas],
  );

  if (variant === "sheet") {
    return (
      <>
        {lines.map((line, index) => {
          const selectedCoa = line.coa_code
            ? coaByCode.get(line.coa_code)
            : undefined;
          const debitNum = Number(line.debit) || 0;
          const creditNum = Number(line.credit) || 0;
          const activeSideLabel =
            debitNum > 0 ? "Debit" : creditNum > 0 ? "Credit" : null;
          const metaParts = [selectedCoa?.account_type, activeSideLabel].filter(
            Boolean,
          );
          const lineTotal =
            debitNum > 0 ? debitNum : creditNum > 0 ? creditNum : undefined;
          const canAutoFill =
            Boolean(onAutoBalanceLine) &&
            autoBalanceAmount > 0 &&
            debitNum === 0 &&
            creditNum === 0;

          return (
            <ErpLineItemRowShell
              key={line.key}
              variant="sheet"
              itemLabel={`Line #${index + 1}`}
              headerMeta={
                metaParts.length > 0 ? (
                  <span className="font-mono text-[11px] text-muted">
                    {metaParts.join(" · ")}
                  </span>
                ) : undefined
              }
              lineTotal={lineTotal}
              canRemove={lines.length > minLines}
              disabled={disabled}
              removeAriaLabel={`Remove line ${index + 1}`}
              removeTitle="Remove line"
              onRemove={() => onRemoveLine(line.key)}
            >
              <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                <ErpFormField
                  htmlFor={`${idPrefix}-coa-${line.key}`}
                  label="COA Account"
                  required
                  size="compact"
                  labelTone="muted"
                  className="sm:col-span-6"
                >
                  <ErpSelect
                    id={`${idPrefix}-coa-${line.key}`}
                    required
                    disabled={disabled}
                    noMargin
                    value={line.coa_code}
                    onChange={(e) =>
                      onUpdateLine(line.key, { coa_code: e.target.value })
                    }
                    className={ERP_SHEET_LINE_CONTROL_CLASS}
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
                  label="Debit"
                  size="compact"
                  labelTone="muted"
                  labelAction={
                    canAutoFill && autoBalanceSide === "DEBIT" ? (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onAutoBalanceLine?.(line.key)}
                        className="cursor-pointer text-[11px] font-medium text-accent transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Auto-fill
                      </button>
                    ) : undefined
                  }
                  className="sm:col-span-3"
                >
                  <ErpAffixedInput
                    id={`${idPrefix}-debit-${line.key}`}
                    type="number"
                    min="0"
                    step="1"
                    disabled={disabled}
                    placeholder="0"
                    value={line.debit}
                    onChange={(e) => onDebitChange(line.key, e.target.value)}
                    prefix="Rp"
                    containerClassName="mt-1 h-9 gap-1.5 bg-surface border-line-strong/80 px-2.5 shadow-2xs"
                    inputClassName="text-[13px]"
                  />
                </ErpFormField>

                <ErpFormField
                  htmlFor={`${idPrefix}-credit-${line.key}`}
                  label="Credit"
                  size="compact"
                  labelTone="muted"
                  labelAction={
                    canAutoFill && autoBalanceSide === "CREDIT" ? (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onAutoBalanceLine?.(line.key)}
                        className="cursor-pointer text-[11px] font-medium text-accent transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Auto-fill
                      </button>
                    ) : undefined
                  }
                  className="sm:col-span-3"
                >
                  <ErpAffixedInput
                    id={`${idPrefix}-credit-${line.key}`}
                    type="number"
                    min="0"
                    step="1"
                    disabled={disabled}
                    placeholder="0"
                    value={line.credit}
                    onChange={(e) => onCreditChange(line.key, e.target.value)}
                    prefix="Rp"
                    containerClassName="mt-1 h-9 gap-1.5 bg-surface border-line-strong/80 px-2.5 shadow-2xs"
                    inputClassName="text-[13px]"
                  />
                </ErpFormField>

                <ErpFormField
                  htmlFor={`${idPrefix}-memo-${line.key}`}
                  label={memoLabel}
                  size="compact"
                  labelTone="muted"
                  className="sm:col-span-12"
                >
                  <ErpInput
                    id={`${idPrefix}-memo-${line.key}`}
                    disabled={disabled}
                    maxLength={255}
                    noMargin
                    placeholder={memoPlaceholder}
                    value={line.memo}
                    onChange={(e) =>
                      onUpdateLine(line.key, { memo: e.target.value })
                    }
                    className={ERP_SHEET_LINE_CONTROL_CLASS}
                  />
                </ErpFormField>
              </div>
            </ErpLineItemRowShell>
          );
        })}
      </>
    );
  }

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
                disabled={disabled}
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
                disabled={disabled}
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
                disabled={disabled}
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
                disabled={disabled}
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
