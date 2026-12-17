"use client";

import type { CoaAccountDto, ProjectSummaryDto } from "@japra/api-contract";
import { useMemo } from "react";
import type { FinanceLedgerLineDraft } from "@/components/erp/finance/useFinanceLedgerLines";
import {
  FinanceLedgerCardRow,
  FinanceLedgerSheetRow,
} from "./FinanceLedgerLineRow";

interface FinanceLedgerLineEditorProps {
  lines: FinanceLedgerLineDraft[];
  coas: CoaAccountDto[];
  projects?: ProjectSummaryDto[];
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
  projects = [],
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
        {lines.map((line, index) => (
          <FinanceLedgerSheetRow
            key={line.key}
            line={line}
            index={index}
            canRemove={lines.length > minLines}
            coas={coas}
            projects={projects}
            selectedCoa={line.coa_code ? coaByCode.get(line.coa_code) : undefined}
            idPrefix={idPrefix}
            disabled={disabled}
            coaPlaceholder={coaPlaceholder}
            memoLabel={memoLabel}
            memoPlaceholder={memoPlaceholder}
            autoBalanceSide={autoBalanceSide}
            autoBalanceAmount={autoBalanceAmount}
            onAutoBalanceLine={onAutoBalanceLine}
            onUpdateLine={onUpdateLine}
            onDebitChange={onDebitChange}
            onCreditChange={onCreditChange}
            onRemoveLine={onRemoveLine}
          />
        ))}
      </>
    );
  }

  return (
    <div className="space-y-3">
      {lines.map((line, index) => (
        <FinanceLedgerCardRow
          key={line.key}
          line={line}
          index={index}
          canRemove={lines.length > minLines}
          coas={coas}
          idPrefix={idPrefix}
          disabled={disabled}
          coaPlaceholder={coaPlaceholder}
          memoLabel={memoLabel}
          memoPlaceholder={memoPlaceholder}
          onUpdateLine={onUpdateLine}
          onDebitChange={onDebitChange}
          onCreditChange={onCreditChange}
          onRemoveLine={onRemoveLine}
        />
      ))}
    </div>
  );
}
