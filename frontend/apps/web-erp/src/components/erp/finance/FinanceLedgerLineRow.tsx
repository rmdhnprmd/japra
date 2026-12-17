"use client";

import type { CoaAccountDto, ProjectSummaryDto } from "@japra/api-contract";
import type { FinanceLedgerLineDraft } from "@/components/erp/finance/useFinanceLedgerLines";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextActionButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ERP_SHEET_LINE_CONTROL_CLASS,
  ErpLineItemRowShell,
} from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

export interface FinanceLedgerLineRowProps {
  line: FinanceLedgerLineDraft;
  index: number;
  canRemove: boolean;
  coas: CoaAccountDto[];
  projects?: ProjectSummaryDto[];
  selectedCoa?: CoaAccountDto;
  idPrefix: string;
  disabled: boolean;
  coaPlaceholder: string;
  memoLabel: string;
  memoPlaceholder: string;
  autoBalanceSide?: "DEBIT" | "CREDIT" | "BALANCED";
  autoBalanceAmount: number;
  onAutoBalanceLine?: (key: string) => void;
  onUpdateLine: (key: string, patch: Partial<FinanceLedgerLineDraft>) => void;
  onDebitChange: (key: string, value: string) => void;
  onCreditChange: (key: string, value: string) => void;
  onRemoveLine: (key: string) => void;
}

function CoaSelectOptions({
  coas,
  placeholder,
}: {
  coas: CoaAccountDto[];
  placeholder: string;
}) {
  return (
    <>
      <option value="">{placeholder}</option>
      {coas.map((coa) => (
        <option key={coa.id} value={coa.code}>
          {coa.code} — {coa.name} ({coa.account_type})
        </option>
      ))}
    </>
  );
}

export function FinanceLedgerSheetRow({
  line,
  index,
  canRemove,
  coas,
  projects = [],
  selectedCoa,
  idPrefix,
  disabled,
  coaPlaceholder,
  memoLabel,
  memoPlaceholder,
  autoBalanceSide,
  autoBalanceAmount,
  onAutoBalanceLine,
  onUpdateLine,
  onDebitChange,
  onCreditChange,
  onRemoveLine,
}: FinanceLedgerLineRowProps) {
  const debitNum = Number(line.debit) || 0;
  const creditNum = Number(line.credit) || 0;
  const activeSideLabel =
    debitNum > 0 ? "Debit" : creditNum > 0 ? "Credit" : null;
  const metaParts = [selectedCoa?.account_type, activeSideLabel].filter(Boolean);
  const lineTotal =
    debitNum > 0 ? debitNum : creditNum > 0 ? creditNum : undefined;
  const canAutoFill =
    Boolean(onAutoBalanceLine) &&
    autoBalanceAmount > 0 &&
    debitNum === 0 &&
    creditNum === 0;

  const renderAutoFillAction = (side: "DEBIT" | "CREDIT") =>
    canAutoFill && autoBalanceSide === side ? (
      <ErpTextActionButton
        disabled={disabled}
        onClick={() => onAutoBalanceLine?.(line.key)}
      >
        Auto-fill
      </ErpTextActionButton>
    ) : undefined;

  return (
    <ErpLineItemRowShell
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
      canRemove={canRemove}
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
            onChange={(e) => onUpdateLine(line.key, { coa_code: e.target.value })}
            className={ERP_SHEET_LINE_CONTROL_CLASS}
          >
            <CoaSelectOptions coas={coas} placeholder={coaPlaceholder} />
          </ErpSelect>
        </ErpFormField>

        <ErpFormField
          htmlFor={`${idPrefix}-debit-${line.key}`}
          label="Debit"
          size="compact"
          labelTone="muted"
          labelAction={renderAutoFillAction("DEBIT")}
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
          labelAction={renderAutoFillAction("CREDIT")}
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
          className={projects.length > 0 ? "sm:col-span-8" : "sm:col-span-12"}
        >
          <ErpInput
            id={`${idPrefix}-memo-${line.key}`}
            disabled={disabled}
            maxLength={255}
            noMargin
            placeholder={memoPlaceholder}
            value={line.memo}
            onChange={(e) => onUpdateLine(line.key, { memo: e.target.value })}
            className={ERP_SHEET_LINE_CONTROL_CLASS}
          />
        </ErpFormField>

        {projects.length > 0 ? (
          <ErpFormField
            htmlFor={`${idPrefix}-project-${line.key}`}
            label="Line Project (optional)"
            size="compact"
            labelTone="muted"
            className="sm:col-span-4"
          >
            <ErpSelect
              id={`${idPrefix}-project-${line.key}`}
              disabled={disabled}
              noMargin
              value={line.project_id ?? ""}
              onChange={(e) => onUpdateLine(line.key, { project_id: e.target.value })}
              className={ERP_SHEET_LINE_CONTROL_CLASS}
            >
              <option value="">— Use Header Project —</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} · {p.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}
      </div>
    </ErpLineItemRowShell>
  );
}

export function FinanceLedgerCardRow({
  line,
  index,
  canRemove,
  coas,
  idPrefix,
  disabled,
  coaPlaceholder,
  memoLabel,
  memoPlaceholder,
  onUpdateLine,
  onDebitChange,
  onCreditChange,
  onRemoveLine,
}: Omit<
  FinanceLedgerLineRowProps,
  "selectedCoa" | "autoBalanceSide" | "autoBalanceAmount" | "onAutoBalanceLine"
>) {
  return (
    <ErpLineItemRowShell
      itemLabel={`Line #${index + 1}`}
      canRemove={canRemove}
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
            onChange={(e) => onUpdateLine(line.key, { coa_code: e.target.value })}
          >
            <CoaSelectOptions coas={coas} placeholder={coaPlaceholder} />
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
            onChange={(e) => onUpdateLine(line.key, { memo: e.target.value })}
          />
        </ErpFormField>
      </div>
    </ErpLineItemRowShell>
  );
}
