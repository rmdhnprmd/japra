"use client";

import type {
  ExchangeRateRecord,
  ExchangeRateSource,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { ArrowLeftRight, Check, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { formatRateId } from "@/components/erp/finance/multicurrency/multiCurrencyUtils";
import type { SaveExchangeRateInput } from "@/components/erp/finance/multicurrency/useMultiCurrencyWorkspace";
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

interface ExchangeRateFormModalProps {
  open: boolean;
  editingRate?: ExchangeRateRecord | null;
  onClose: () => void;
  submitting: boolean;
  foreignCurrencies: TenantCurrencyRecord[];
  onSubmit: (
    input: SaveExchangeRateInput,
    editingRateId?: string,
  ) => Promise<boolean>;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Quiet-luxury sheet modal to record or edit an effective-dated foreign-currency rate to IDR.
 */
export function ExchangeRateFormModal({
  open,
  editingRate = null,
  onClose,
  submitting,
  foreignCurrencies,
  onSubmit,
}: ExchangeRateFormModalProps) {
  const defaultCode = foreignCurrencies[0]?.currency_code ?? "USD";

  const [fromCurrency, setFromCurrency] = useState(defaultCode);
  const [rateValue, setRateValue] = useState("15800");
  const [effectiveDate, setEffectiveDate] = useState(getTodayIso);
  const [source, setSource] = useState<ExchangeRateSource>("BI_JISDOR");
  const [prevEditing, setPrevEditing] = useState<ExchangeRateRecord | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open !== prevOpen || editingRate !== prevEditing) {
    setPrevOpen(open);
    setPrevEditing(editingRate);
    if (open) {
      if (editingRate) {
        setFromCurrency(editingRate.from_currency);
        setRateValue(String(editingRate.rate));
        setEffectiveDate(editingRate.effective_date);
        setSource(editingRate.source);
      } else {
        setFromCurrency(foreignCurrencies[0]?.currency_code ?? "USD");
        setRateValue("15800");
        setEffectiveDate(getTodayIso());
        setSource("BI_JISDOR");
      }
    }
  }

  const isEditing = Boolean(editingRate);
  const resolvedCurrency = isEditing
    ? fromCurrency
    : foreignCurrencies.length > 0 &&
        !foreignCurrencies.some((c) => c.currency_code === fromCurrency)
      ? defaultCode
      : fromCurrency;

  const normalizedCode = resolvedCurrency.trim().toUpperCase();
  const parsedRate = Number(rateValue);
  const isValid =
    normalizedCode.length === 3 &&
    Number.isFinite(parsedRate) &&
    parsedRate > 0 &&
    effectiveDate.length > 0;

  function resetForm() {
    setFromCurrency(foreignCurrencies[0]?.currency_code ?? "USD");
    setRateValue("15800");
    setEffectiveDate(getTodayIso());
    setSource("BI_JISDOR");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValid || submitting) return;
    const ok = await onSubmit(
      {
        from_currency: normalizedCode,
        rate: parsedRate,
        effective_date: effectiveDate,
        source,
      },
      editingRate?.id,
    );
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={resetForm}
      title={
        isEditing
          ? `Edit Exchange Rate · ${normalizedCode}/IDR`
          : "Record Exchange Rate"
      }
      titleId="mc-rate-modal-title"
      subtitle="Set an effective-dated conversion rate against base IDR."
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!isValid}
      submitVariant="cta"
      submitIcon={
        isEditing ? (
          <Check className="size-3.5" aria-hidden />
        ) : (
          <Plus className="size-3.5" aria-hidden />
        )
      }
      submitLabel={
        submitting
          ? "Saving..."
          : isEditing
            ? "Save Changes"
            : "Save Exchange Rate"
      }
      footerLeading={
        isValid ? (
          <span className="font-mono text-ink">
            1 {normalizedCode} = Rp {formatRateId(parsedRate)}
          </span>
        ) : (
          "Target base currency: IDR"
        )
      }
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField
              htmlFor="mc-rate-from"
              label="From Currency"
              required
            >
              {foreignCurrencies.length > 0 && !isEditing ? (
                <ErpSelect
                  id="mc-rate-from"
                  name="from_currency"
                  noMargin
                  value={resolvedCurrency}
                  disabled={submitting}
                  onChange={(e) => setFromCurrency(e.target.value)}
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
                  id="mc-rate-from"
                  name="from_currency"
                  required
                  noMargin
                  mono
                  maxLength={3}
                  placeholder="USD"
                  value={resolvedCurrency}
                  disabled={submitting || isEditing}
                  onChange={(e) => setFromCurrency(e.target.value)}
                  className={`${ERP_SPLIT_INPUT_CLASS} uppercase`}
                />
              )}
            </ErpFormField>

            <ErpFormField
              htmlFor="mc-rate-value"
              label="Rate (1 Unit in IDR)"
              required
            >
              <ErpInput
                id="mc-rate-value"
                name="rate"
                type="number"
                step="0.0001"
                min="0.0001"
                required
                noMargin
                mono
                placeholder="15800"
                value={rateValue}
                disabled={submitting}
                onChange={(e) => setRateValue(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField
              htmlFor="mc-rate-date"
              label="Effective Date"
              required
            >
              <ErpInput
                id="mc-rate-date"
                name="effective_date"
                type="date"
                required
                noMargin
                value={effectiveDate}
                disabled={submitting}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpFormField htmlFor="mc-rate-source" label="Rate Source">
              <ErpSelect
                id="mc-rate-source"
                name="source"
                noMargin
                value={source}
                disabled={submitting}
                onChange={(e) => setSource(e.target.value as ExchangeRateSource)}
                className={ERP_SPLIT_INPUT_CLASS}
              >
                <option value="BI_JISDOR">BI JISDOR</option>
                <option value="MANUAL">Manual</option>
                <option value="API">API Feed</option>
              </ErpSelect>
            </ErpFormField>
          </div>

          <ErpGovernanceNote
            icon={ArrowLeftRight}
            tone="muted"
            title="Effective-Dated Lookup"
          >
            Transactions and period-end revaluations automatically resolve the latest
            rate on or before their posting date unless overridden.
          </ErpGovernanceNote>
        </div>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
