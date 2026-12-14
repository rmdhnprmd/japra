"use client";

import type { TenantCurrencyRecord } from "@japra/api-contract";
import { Scale } from "lucide-react";
import { useState, type FormEvent } from "react";
import type {
  BranchOption,
  PostFxRevaluationInput,
} from "@/components/erp/finance/multicurrency/useMultiCurrencyWorkspace";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

interface FxRevaluationFormModalProps {
  open: boolean;
  onClose: () => void;
  submitting: boolean;
  branches: BranchOption[];
  activeBranchId?: string;
  foreignCurrencies: TenantCurrencyRecord[];
  onSubmit: (input: PostFxRevaluationInput) => Promise<boolean>;
}

/**
 * Quiet-luxury sheet modal to execute period-end mark-to-market FX revaluation.
 */
export function FxRevaluationFormModal({
  open,
  onClose,
  submitting,
  branches,
  activeBranchId,
  foreignCurrencies,
  onSubmit,
}: FxRevaluationFormModalProps) {
  const defaultCode = foreignCurrencies[0]?.currency_code ?? "USD";

  const [revalBranchId, setRevalBranchId] = useState(
    activeBranchId ?? branches[0]?.id ?? "",
  );
  const [revalCurrency, setRevalCurrency] = useState(defaultCode);
  const [closingRate, setClosingRate] = useState("");

  const effectiveBranchId =
    activeBranchId || revalBranchId || branches[0]?.id || "";
  const resolvedCurrency =
    foreignCurrencies.length > 0 &&
    !foreignCurrencies.some((c) => c.currency_code === revalCurrency)
      ? defaultCode
      : revalCurrency;

  const parsedClosingRate = closingRate.trim()
    ? Number(closingRate)
    : undefined;
  const isClosingRateValid =
    parsedClosingRate === undefined ||
    (Number.isFinite(parsedClosingRate) && parsedClosingRate > 0);
  const isValid =
    Boolean(effectiveBranchId) &&
    resolvedCurrency.trim().length === 3 &&
    isClosingRateValid;

  function resetForm() {
    setRevalBranchId(activeBranchId ?? branches[0]?.id ?? "");
    setRevalCurrency(foreignCurrencies[0]?.currency_code ?? "USD");
    setClosingRate("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValid || submitting) return;
    const ok = await onSubmit({
      branch_id: effectiveBranchId,
      currency_code: resolvedCurrency.trim().toUpperCase(),
      closing_rate: parsedClosingRate,
    });
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={resetForm}
      title="Run Period-End FX Revaluation"
      titleId="mc-reval-modal-title"
      subtitle="Post unrealized mark-to-market FX gain/loss journals for open positions."
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!isValid}
      submitVariant="cta"
      submitIcon={<Scale className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Posting..." : "Post Unrealized Revaluation"}
      footerLeading="Leave closing rate empty to use the latest recorded rate."
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="space-y-5">
          {!activeBranchId ? (
            <ErpFormField htmlFor="fx-reval-branch" label="Branch" required>
              <ErpSelect
                id="fx-reval-branch"
                name="reval_branch_id"
                noMargin
                value={effectiveBranchId}
                disabled={submitting}
                onChange={(e) => setRevalBranchId(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField
              htmlFor="fx-reval-currency"
              label="Currency"
              required
            >
              {foreignCurrencies.length > 0 ? (
                <ErpSelect
                  id="fx-reval-currency"
                  name="reval_currency_code"
                  noMargin
                  value={resolvedCurrency}
                  disabled={submitting}
                  onChange={(e) => setRevalCurrency(e.target.value)}
                  className={ERP_SPLIT_INPUT_CLASS}
                >
                  {foreignCurrencies.map((c) => (
                    <option key={c.currency_code} value={c.currency_code}>
                      {c.currency_code} — {c.name}
                    </option>
                  ))}
                </ErpSelect>
              ) : (
                <ErpInput
                  id="fx-reval-currency"
                  name="reval_currency_code"
                  required
                  noMargin
                  mono
                  maxLength={3}
                  placeholder="USD"
                  value={resolvedCurrency}
                  disabled={submitting}
                  onChange={(e) => setRevalCurrency(e.target.value)}
                  className={`${ERP_SPLIT_INPUT_CLASS} uppercase`}
                />
              )}
            </ErpFormField>

            <ErpFormField
              htmlFor="fx-reval-rate"
              label="Closing Rate (IDR)"
            >
              <ErpInput
                id="fx-reval-rate"
                name="closing_rate"
                type="number"
                step="0.01"
                min="0.01"
                noMargin
                mono
                placeholder="Auto latest"
                value={closingRate}
                disabled={submitting}
                onChange={(e) => setClosingRate(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          <ErpGovernanceNote
            icon={Scale}
            tone="muted"
            title="PSAK 10 Mark-to-Market"
          >
            Revalues all unsettled AR and AP balances in the selected currency and posts
            the net unrealized gain or loss directly to the general ledger.
          </ErpGovernanceNote>
        </div>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
