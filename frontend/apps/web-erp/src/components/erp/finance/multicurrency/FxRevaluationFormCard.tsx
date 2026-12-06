"use client";

import { Scale } from "lucide-react";
import type { FxBranchOption } from "@/components/erp/finance/multicurrency/useFxGainLossTab";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface FxRevaluationFormCardProps {
  branches: FxBranchOption[];
  activeBranchId?: string;
  effectiveRevalBranchId: string;
  revalCurrency: string;
  closingRate: string;
  busy: boolean;
  onBranchChange: (value: string) => void;
  onCurrencyChange: (value: string) => void;
  onClosingRateChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function FxRevaluationFormCard({
  branches,
  activeBranchId,
  effectiveRevalBranchId,
  revalCurrency,
  closingRate,
  busy,
  onBranchChange,
  onCurrencyChange,
  onClosingRateChange,
  onSubmit,
}: FxRevaluationFormCardProps) {
  return (
    <ErpFormSectionCard
      icon={Scale}
      title="Period-End FX Revaluation"
      description="Post unrealized mark-to-market FX gain/loss journals."
      className="space-y-4"
    >
      <form onSubmit={onSubmit} className="space-y-3">
        {!activeBranchId ? (
          <ErpFormField htmlFor="fx-reval-branch" label="Branch" size="compact" required>
            <ErpSelect
              id="fx-reval-branch"
              name="reval_branch_id"
              sizeVariant="compact"
              value={effectiveRevalBranchId}
              onChange={(e) => onBranchChange(e.target.value)}
              required
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <ErpFormField htmlFor="fx-reval-currency" label="Currency" size="compact" required>
            <ErpInput
              id="fx-reval-currency"
              name="reval_currency_code"
              sizeVariant="compact"
              mono
              value={revalCurrency}
              onChange={(e) => onCurrencyChange(e.target.value)}
              maxLength={3}
              placeholder="USD"
              className="uppercase"
              required
            />
          </ErpFormField>
          <ErpFormField htmlFor="fx-reval-rate" label="Closing Rate (IDR)" size="compact">
            <ErpInput
              id="fx-reval-rate"
              name="closing_rate"
              type="number"
              step="0.01"
              min="0.01"
              sizeVariant="compact"
              mono
              value={closingRate}
              onChange={(e) => onClosingRateChange(e.target.value)}
              placeholder="Auto latest"
            />
          </ErpFormField>
        </div>

        <ErpButton type="submit" variant="cta" size="sm" fullWidth disabled={busy}>
          Post Unrealized Revaluation
        </ErpButton>
      </form>
    </ErpFormSectionCard>
  );
}
