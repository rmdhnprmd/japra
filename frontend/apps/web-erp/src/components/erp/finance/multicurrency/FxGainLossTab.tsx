"use client";

import type {
  FxRevaluationRunRecord,
  FxTransactionRecord,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { FxPositionFormCard } from "./FxPositionFormCard";
import { FxRevaluationFormCard } from "./FxRevaluationFormCard";
import { FxRevaluationHistoryCard } from "./FxRevaluationHistoryCard";
import { FxTransactionsTableCard } from "./FxTransactionsTableCard";
import { type FxBranchOption, useFxGainLossTab } from "./useFxGainLossTab";

interface Props {
  branches: FxBranchOption[];
  activeBranchId?: string;
  currencies: TenantCurrencyRecord[];
  transactions: FxTransactionRecord[];
  revaluations: FxRevaluationRunRecord[];
  canMutate: boolean;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function FxGainLossTab({
  branches,
  activeBranchId,
  currencies,
  transactions,
  revaluations,
  canMutate,
  onRefresh,
  onNotice,
  onError,
}: Props) {
  const state = useFxGainLossTab({
    branches,
    activeBranchId,
    currencies,
    onRefresh,
    onNotice,
    onError,
  });

  return (
    <div className="space-y-5">
      {canMutate ? (
        <div className="grid gap-5 lg:grid-cols-3">
          <FxPositionFormCard
            branches={branches}
            activeBranchId={activeBranchId}
            effectiveTxBranchId={state.effectiveTxBranchId}
            direction={state.direction}
            refCode={state.refCode}
            counterparty={state.counterparty}
            currency={state.currency}
            amount={state.amount}
            bookingRate={state.bookingRate}
            busy={state.busy}
            onBranchChange={state.setSelectedBranchId}
            onDirectionChange={state.setDirection}
            onRefCodeChange={state.setRefCode}
            onCounterpartyChange={state.setCounterparty}
            onCurrencyChange={state.setCurrency}
            onAmountChange={state.setAmount}
            onBookingRateChange={state.setBookingRate}
            onSubmit={state.handleCreateTx}
          />
          <FxRevaluationFormCard
            branches={branches}
            activeBranchId={activeBranchId}
            effectiveRevalBranchId={state.effectiveRevalBranchId}
            revalCurrency={state.revalCurrency}
            closingRate={state.closingRate}
            busy={state.busy}
            onBranchChange={state.setRevalBranchId}
            onCurrencyChange={state.setRevalCurrency}
            onClosingRateChange={state.setClosingRate}
            onSubmit={state.handleReval}
          />
        </div>
      ) : null}

      <FxTransactionsTableCard
        transactions={transactions}
        canMutate={canMutate}
        busy={state.busy}
        settleRateById={state.settleRateById}
        onSettleRateChange={state.setSettleRate}
        onSettle={state.handleSettle}
      />

      <FxRevaluationHistoryCard revaluations={revaluations} />
    </div>
  );
}
