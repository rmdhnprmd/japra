"use client";

import { FileText } from "lucide-react";
import { ErpDocumentTotalsBreakdown } from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

export interface ErpFinancialExtraRow {
  label: string;
  amount: number;
  tone?: "default" | "success" | "warning" | "emphasis";
}

interface ErpDocumentFinancialSummaryCardProps {
  title?: string;
  subtotal: number;
  discount?: number;
  tax: number;
  total: number;
  taxLabel?: string;
  totalLabel?: string;
  extraRows?: ReadonlyArray<ErpFinancialExtraRow>;
}

const ROW_TONE_CLASS: Record<NonNullable<ErpFinancialExtraRow["tone"]>, string> = {
  default: "text-muted",
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  emphasis: "font-semibold text-ink",
};

/**
 * Reusable sidebar card displaying Subtotal / Discount / Tax / Grand Total plus optional settlement rows.
 */
export function ErpDocumentFinancialSummaryCard({
  title = "Financial Summary",
  subtotal,
  discount = 0,
  tax,
  total,
  taxLabel,
  totalLabel,
  extraRows = [],
}: ErpDocumentFinancialSummaryCardProps) {
  return (
    <ErpFormSectionCard icon={FileText} title={title}>
      <div className="mt-4 font-mono text-xs">
        <ErpDocumentTotalsBreakdown
          subtotal={subtotal}
          discount={discount}
          tax={tax}
          total={total}
          taxLabel={taxLabel}
          totalLabel={totalLabel}
        />
        {extraRows.length > 0 ? (
          <div className="mt-3 space-y-1.5 border-t border-line pt-3">
            {extraRows.map((row) => (
              <div
                key={row.label}
                className={`flex items-center justify-between ${
                  row.tone === "emphasis" ? "font-semibold text-ink" : "text-muted"
                }`}
              >
                <span>{row.label}</span>
                <span className={ROW_TONE_CLASS[row.tone ?? "default"]}>
                  {formatIdr(row.amount)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </ErpFormSectionCard>
  );
}
