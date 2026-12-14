"use client";

import type { FxTransactionRecord } from "@japra/api-contract";
import { CheckCircle2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  estimateRealizedFxGainLoss,
  formatForeignAmount,
  formatRateId,
} from "@/components/erp/finance/multicurrency/multiCurrencyUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpCodeBadge,
  ErpSheetModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatIdr } from "@/lib/workspace/formatters";

interface SettleFxPositionModalProps {
  transaction: FxTransactionRecord | null;
  onClose: () => void;
  submitting: boolean;
  onSettle: (txId: string, settlementRate?: number) => Promise<boolean>;
}

/**
 * Quiet-luxury settlement sheet modal: displays booking baseline, captures an
 * optional settlement rate override, and previews estimated realized FX gain/loss.
 */
export function SettleFxPositionModal({
  transaction,
  onClose,
  submitting,
  onSettle,
}: SettleFxPositionModalProps) {
  const [rateInput, setRateInput] = useState("");

  const trimmed = rateInput.trim();
  const parsedRate = trimmed ? Number(trimmed) : undefined;
  const isRateValid =
    parsedRate === undefined ||
    (Number.isFinite(parsedRate) && parsedRate > 0);

  const estimatedGainLoss =
    transaction && parsedRate !== undefined && isRateValid
      ? estimateRealizedFxGainLoss(transaction, parsedRate)
      : null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!transaction || !isRateValid || submitting) return;
    const ok = await onSettle(transaction.id, parsedRate);
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={Boolean(transaction)}
      onClose={onClose}
      onExited={() => setRateInput("")}
      title="Settle FX Position"
      titleId="mc-settle-modal-title"
      titleBadge={
        transaction ? (
          <>
            <ErpCodeBadge code={transaction.reference_code} />
            <ErpStatusBadge tone={transaction.direction === "AR" ? "sky" : "peach"}>
              {transaction.direction}
            </ErpStatusBadge>
          </>
        ) : undefined
      }
      subtitle={
        transaction?.counterparty_name
          ? `Counterparty: ${transaction.counterparty_name}`
          : "Recognize realized PSAK 10 FX gain/loss and post settlement journal."
      }
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!transaction || !isRateValid}
      submitVariant="positive"
      submitIcon={<CheckCircle2 className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Settling..." : "Confirm Settlement"}
      footerLeading="Posts realized FX gain/loss journal to GL."
    >
      {transaction ? (
        <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
          <div className="space-y-6">
            <ErpSheetSummaryStrip
              items={[
                {
                  label: "Foreign Amount",
                  value: formatForeignAmount(
                    transaction.foreign_amount,
                    transaction.currency_code,
                  ),
                  mono: true,
                },
                {
                  label: "Booking Rate",
                  value: `Rp ${formatRateId(transaction.booking_rate)}`,
                  mono: true,
                  tone: "muted",
                },
                {
                  label: "Booking Value (IDR)",
                  value: formatIdr(transaction.booking_base_amount),
                  mono: true,
                },
              ]}
            />

            <ErpFormField
              htmlFor="fx-settle-rate-input"
              label={`Settlement Rate (1 ${transaction.currency_code} in IDR)`}
              labelAction={
                <span className="font-mono text-[11px] text-muted">
                  Optional · Auto latest
                </span>
              }
            >
              <ErpInput
                id="fx-settle-rate-input"
                name="settlement_rate"
                type="number"
                step="0.01"
                min="0.01"
                noMargin
                mono
                placeholder="Auto latest recorded rate"
                value={rateInput}
                disabled={submitting}
                onChange={(e) => setRateInput(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            {estimatedGainLoss !== null ? (
              <div className="flex items-baseline justify-between gap-4 border-t border-line pt-4">
                <span className="text-xs font-medium text-muted">
                  Estimated realized FX impact
                </span>
                <span
                  className={`font-mono text-base font-semibold tabular-nums ${
                    estimatedGainLoss >= 0 ? "text-positive" : "text-danger"
                  }`}
                >
                  {estimatedGainLoss > 0 ? "+" : ""}
                  {formatIdr(estimatedGainLoss)}
                </span>
              </div>
            ) : null}
          </div>
        </ErpSplitFormCanvas>
      ) : null}
    </ErpSheetModal>
  );
}
