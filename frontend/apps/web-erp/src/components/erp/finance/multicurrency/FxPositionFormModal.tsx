"use client";

import type { FxDirection, TenantCurrencyRecord } from "@japra/api-contract";
import { Plus, Receipt } from "lucide-react";
import { useState, type FormEvent } from "react";
import type {
  BookFxPositionInput,
  BranchOption,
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
import {
  ErpSegmentedControl,
  type ErpSegmentedOption,
} from "@/components/erp/shared/forms/ErpSegmentedControl";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

const DIRECTION_OPTIONS: ReadonlyArray<ErpSegmentedOption<FxDirection>> = [
  { value: "AR", label: "AR (Receivable)" },
  { value: "AP", label: "AP (Payable)" },
];

interface FxPositionFormModalProps {
  open: boolean;
  onClose: () => void;
  submitting: boolean;
  branches: BranchOption[];
  activeBranchId?: string;
  foreignCurrencies: TenantCurrencyRecord[];
  onSubmit: (input: BookFxPositionInput) => Promise<boolean>;
}

/**
 * Quiet-luxury sheet modal to book a new open foreign-currency AR/AP position.
 */
export function FxPositionFormModal({
  open,
  onClose,
  submitting,
  branches,
  activeBranchId,
  foreignCurrencies,
  onSubmit,
}: FxPositionFormModalProps) {
  const defaultCode = foreignCurrencies[0]?.currency_code ?? "USD";

  const [selectedBranchId, setSelectedBranchId] = useState(
    activeBranchId ?? branches[0]?.id ?? "",
  );
  const [direction, setDirection] = useState<FxDirection>("AR");
  const [refCode, setRefCode] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [currency, setCurrency] = useState(defaultCode);
  const [amount, setAmount] = useState("1000");
  const [bookingRate, setBookingRate] = useState("");

  const effectiveBranchId =
    activeBranchId || selectedBranchId || branches[0]?.id || "";
  const resolvedCurrency =
    foreignCurrencies.length > 0 &&
    !foreignCurrencies.some((c) => c.currency_code === currency)
      ? defaultCode
      : currency;

  const parsedAmount = Number(amount);
  const parsedBookingRate = bookingRate.trim()
    ? Number(bookingRate)
    : undefined;
  const isBookingRateValid =
    parsedBookingRate === undefined ||
    (Number.isFinite(parsedBookingRate) && parsedBookingRate > 0);
  const isValid =
    Boolean(effectiveBranchId) &&
    refCode.trim().length > 0 &&
    resolvedCurrency.trim().length === 3 &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    isBookingRateValid;

  function resetForm() {
    setSelectedBranchId(activeBranchId ?? branches[0]?.id ?? "");
    setDirection("AR");
    setRefCode("");
    setCounterparty("");
    setCurrency(foreignCurrencies[0]?.currency_code ?? "USD");
    setAmount("1000");
    setBookingRate("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValid || submitting) return;
    const ok = await onSubmit({
      branch_id: effectiveBranchId,
      direction,
      reference_code: refCode.trim(),
      counterparty_name: counterparty.trim() || undefined,
      currency_code: resolvedCurrency.trim().toUpperCase(),
      foreign_amount: parsedAmount,
      booking_rate: parsedBookingRate,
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
      title="Book FX Position"
      titleId="mc-fx-book-modal-title"
      subtitle="Record an open foreign-currency AR or AP exposure for PSAK 10 tracking."
      panelClassName="w-full max-w-xl"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!isValid}
      submitVariant="cta"
      submitIcon={<Plus className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Booking..." : "Book Position"}
      footerLeading="Leave booking rate empty to use the latest recorded rate."
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-[11.5px] font-medium text-muted">
                Direction <span className="text-danger">*</span>
              </span>
              <ErpSegmentedControl<FxDirection>
                id="fx-tx-direction"
                ariaLabel="FX position direction"
                size="sm"
                options={DIRECTION_OPTIONS}
                value={direction}
                onChange={setDirection}
              />
            </div>

            {!activeBranchId ? (
              <ErpFormField htmlFor="fx-tx-branch" label="Branch" required>
                <ErpSelect
                  id="fx-tx-branch"
                  name="branch_id"
                  noMargin
                  value={effectiveBranchId}
                  disabled={submitting}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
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
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField
              htmlFor="fx-tx-ref"
              label="Reference Code"
              required
            >
              <ErpInput
                id="fx-tx-ref"
                name="reference_code"
                required
                noMargin
                mono
                placeholder="INV-USD-001"
                value={refCode}
                disabled={submitting}
                onChange={(e) => setRefCode(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpFormField htmlFor="fx-tx-counterparty" label="Counterparty">
              <ErpInput
                id="fx-tx-counterparty"
                name="counterparty_name"
                noMargin
                placeholder="Customer or vendor name"
                value={counterparty}
                disabled={submitting}
                onChange={(e) => setCounterparty(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <ErpFormField htmlFor="fx-tx-currency" label="Currency" required>
              {foreignCurrencies.length > 0 ? (
                <ErpSelect
                  id="fx-tx-currency"
                  name="currency_code"
                  noMargin
                  value={resolvedCurrency}
                  disabled={submitting}
                  onChange={(e) => setCurrency(e.target.value)}
                  className={ERP_SPLIT_INPUT_CLASS}
                >
                  {foreignCurrencies.map((c) => (
                    <option key={c.currency_code} value={c.currency_code}>
                      {c.currency_code}
                    </option>
                  ))}
                </ErpSelect>
              ) : (
                <ErpInput
                  id="fx-tx-currency"
                  name="currency_code"
                  required
                  noMargin
                  mono
                  maxLength={3}
                  placeholder="USD"
                  value={resolvedCurrency}
                  disabled={submitting}
                  onChange={(e) => setCurrency(e.target.value)}
                  className={`${ERP_SPLIT_INPUT_CLASS} uppercase`}
                />
              )}
            </ErpFormField>

            <ErpFormField
              htmlFor="fx-tx-amount"
              label="Foreign Amount"
              required
            >
              <ErpInput
                id="fx-tx-amount"
                name="foreign_amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                noMargin
                mono
                placeholder="1000"
                value={amount}
                disabled={submitting}
                onChange={(e) => setAmount(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor="fx-tx-rate"
              label="Booking Rate (IDR)"
            >
              <ErpInput
                id="fx-tx-rate"
                name="booking_rate"
                type="number"
                step="0.01"
                min="0.01"
                noMargin
                mono
                placeholder="Auto latest"
                value={bookingRate}
                disabled={submitting}
                onChange={(e) => setBookingRate(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          <ErpGovernanceNote
            icon={Receipt}
            tone="muted"
            title="PSAK 10 Open Exposure"
          >
            Booked positions stay open for period-end mark-to-market revaluation until
            settled against IDR.
          </ErpGovernanceNote>
        </div>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
