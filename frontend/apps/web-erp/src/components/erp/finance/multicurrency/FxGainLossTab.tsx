"use client";

import type {
  FxRevaluationRunRecord,
  FxTransactionRecord,
} from "@japra/api-contract";
import { FxRevaluationHistorySection } from "./FxRevaluationHistorySection";
import { FxTransactionsSection } from "./FxTransactionsSection";

interface FxGainLossTabProps {
  transactions: FxTransactionRecord[];
  revaluations: FxRevaluationRunRecord[];
  canMutate: boolean;
  onOpenBookModal: () => void;
  onOpenRevalModal: () => void;
  onSelectSettle: (tx: FxTransactionRecord) => void;
}

export function FxGainLossTab({
  transactions,
  revaluations,
  canMutate,
  onOpenBookModal,
  onOpenRevalModal,
  onSelectSettle,
}: FxGainLossTabProps) {
  return (
    <div className="space-y-10">
      <FxTransactionsSection
        transactions={transactions}
        canMutate={canMutate}
        onOpenBookModal={onOpenBookModal}
        onSelectSettle={onSelectSettle}
      />
      <FxRevaluationHistorySection
        revaluations={revaluations}
        canMutate={canMutate}
        onOpenRevalModal={onOpenRevalModal}
      />
    </div>
  );
}
