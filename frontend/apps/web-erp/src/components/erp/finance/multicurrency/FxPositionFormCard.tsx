"use client";

import type { FxDirection } from "@japra/api-contract";
import { Plus, Receipt } from "lucide-react";
import type { FxBranchOption } from "@/components/erp/finance/multicurrency/useFxGainLossTab";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface FxPositionFormCardProps {
  branches: FxBranchOption[];
  activeBranchId?: string;
  effectiveTxBranchId: string;
  direction: FxDirection;
  refCode: string;
  counterparty: string;
  currency: string;
  amount: string;
  bookingRate: string;
  busy: boolean;
  onBranchChange: (value: string) => void;
  onDirectionChange: (value: FxDirection) => void;
  onRefCodeChange: (value: string) => void;
  onCounterpartyChange: (value: string) => void;
  onCurrencyChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onBookingRateChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function FxPositionFormCard({
  branches,
  activeBranchId,
  effectiveTxBranchId,
  direction,
  refCode,
  counterparty,
  currency,
  amount,
  bookingRate,
  busy,
  onBranchChange,
  onDirectionChange,
  onRefCodeChange,
  onCounterpartyChange,
  onCurrencyChange,
  onAmountChange,
  onBookingRateChange,
  onSubmit,
}: FxPositionFormCardProps) {
  return (
    <ErpFormSectionCard
      icon={Receipt}
      title="Record Foreign-Currency AR/AP Position"
      description="Book open foreign-currency receivables or payables for PSAK 10 tracking."
      className="space-y-4 lg:col-span-2"
    >
      <form
        onSubmit={onSubmit}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {!activeBranchId ? (
          <ErpFormField htmlFor="fx-tx-branch" label="Branch" size="compact" required>
            <ErpSelect
              id="fx-tx-branch"
              name="branch_id"
              sizeVariant="compact"
              value={effectiveTxBranchId}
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

        <ErpFormField htmlFor="fx-tx-direction" label="Direction" size="compact" required>
          <ErpSelect
            id="fx-tx-direction"
            name="direction"
            sizeVariant="compact"
            value={direction}
            onChange={(e) => onDirectionChange(e.target.value as FxDirection)}
          >
            <option value="AR">AR (Receivable)</option>
            <option value="AP">AP (Payable)</option>
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="fx-tx-ref" label="Reference Code" size="compact" required>
          <ErpInput
            id="fx-tx-ref"
            name="reference_code"
            sizeVariant="compact"
            mono
            value={refCode}
            onChange={(e) => onRefCodeChange(e.target.value)}
            placeholder="INV-USD-001"
            required
          />
        </ErpFormField>

        <ErpFormField htmlFor="fx-tx-counterparty" label="Counterparty" size="compact">
          <ErpInput
            id="fx-tx-counterparty"
            name="counterparty_name"
            sizeVariant="compact"
            value={counterparty}
            onChange={(e) => onCounterpartyChange(e.target.value)}
            placeholder="Optional customer/vendor"
          />
        </ErpFormField>

        <ErpFormField htmlFor="fx-tx-currency" label="Currency" size="compact" required>
          <ErpInput
            id="fx-tx-currency"
            name="currency_code"
            sizeVariant="compact"
            mono
            value={currency}
            onChange={(e) => onCurrencyChange(e.target.value)}
            maxLength={3}
            placeholder="USD"
            className="uppercase"
            required
          />
        </ErpFormField>

        <ErpFormField htmlFor="fx-tx-amount" label="Foreign Amount" size="compact" required>
          <ErpInput
            id="fx-tx-amount"
            name="foreign_amount"
            type="number"
            step="0.01"
            min="0.01"
            sizeVariant="compact"
            mono
            value={amount}
            onChange={(e) => onAmountChange(e.target.value)}
            placeholder="1000"
            required
          />
        </ErpFormField>

        <ErpFormField htmlFor="fx-tx-rate" label="Booking Rate (IDR)" size="compact">
          <ErpInput
            id="fx-tx-rate"
            name="booking_rate"
            type="number"
            step="0.01"
            min="0.01"
            sizeVariant="compact"
            mono
            value={bookingRate}
            onChange={(e) => onBookingRateChange(e.target.value)}
            placeholder="Auto latest"
          />
        </ErpFormField>

        <div className="flex items-end">
          <ErpButton type="submit" size="sm" fullWidth disabled={busy}>
            <Plus className="size-3.5" aria-hidden />
            <span>Book Position</span>
          </ErpButton>
        </div>
      </form>
    </ErpFormSectionCard>
  );
}
