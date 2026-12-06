"use client";

import type { FxDirection, TenantCurrencyRecord } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import {
  createFxTransaction,
  runFxRevaluation,
  settleFxTransaction,
} from "@/lib/workspace/client/multiCurrencyClient";
import { formatIdr } from "@/lib/workspace/formatters";

export interface FxBranchOption {
  id: string;
  name: string;
}

interface UseFxGainLossTabParams {
  branches: FxBranchOption[];
  activeBranchId?: string;
  currencies: TenantCurrencyRecord[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function useFxGainLossTab({
  branches,
  activeBranchId,
  currencies,
  onRefresh,
  onNotice,
  onError,
}: UseFxGainLossTabParams) {
  const foreignCurrencies = useMemo(
    () => currencies.filter((c) => !c.is_base),
    [currencies],
  );
  const defaultForeign = foreignCurrencies[0]?.currency_code ?? "USD";

  const [selectedBranchId, setSelectedBranchId] = useState(
    activeBranchId ?? branches[0]?.id ?? "",
  );
  const [direction, setDirection] = useState<FxDirection>("AR");
  const [refCode, setRefCode] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [currency, setCurrency] = useState(defaultForeign);
  const [amount, setAmount] = useState("1000");
  const [bookingRate, setBookingRate] = useState("");
  const [settleRateById, setSettleRateById] = useState<Record<string, string>>(
    {},
  );
  const [revalBranchId, setRevalBranchId] = useState(
    activeBranchId ?? branches[0]?.id ?? "",
  );
  const [revalCurrency, setRevalCurrency] = useState(defaultForeign);
  const [closingRate, setClosingRate] = useState("");
  const { submitting: busy, runAction } = useErpAsyncAction(onError);

  const effectiveTxBranchId =
    activeBranchId || selectedBranchId || branches[0]?.id || "";
  const effectiveRevalBranchId =
    activeBranchId || revalBranchId || branches[0]?.id || "";

  async function handleCreateTx(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveTxBranchId) {
      onError("Please select a target branch.");
      return;
    }
    await runAction(
      () =>
        createFxTransaction({
          branch_id: effectiveTxBranchId,
          direction,
          reference_code: refCode.trim(),
          counterparty_name: counterparty.trim() || undefined,
          currency_code: currency.trim().toUpperCase(),
          foreign_amount: Number(amount),
          booking_rate: bookingRate ? Number(bookingRate) : undefined,
        }),
      {
        errorFallback: "Failed to create FX exposure.",
        onSuccess: async () => {
          setRefCode("");
          setCounterparty("");
          setBookingRate("");
          onNotice("Foreign-currency exposure recorded.");
          await onRefresh();
        },
      },
    );
  }

  async function handleSettle(txId: string) {
    const rateStr = settleRateById[txId];
    await runAction(
      () =>
        settleFxTransaction(txId, {
          settlement_rate: rateStr ? Number(rateStr) : undefined,
        }),
      {
        errorFallback: "Failed to settle FX transaction.",
        onSuccess: async (res) => {
          onNotice(
            `Settled (Realized FX: ${formatIdr(res.realized_gain_loss_idr)}${res.journal_number ? ` · ${res.journal_number}` : ""}).`,
          );
          await onRefresh();
        },
      },
    );
  }

  async function handleReval(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveRevalBranchId) {
      onError("Please select a target branch for revaluation.");
      return;
    }
    await runAction(
      () =>
        runFxRevaluation({
          branch_id: effectiveRevalBranchId,
          currency_code: revalCurrency.trim().toUpperCase(),
          closing_rate: closingRate ? Number(closingRate) : undefined,
        }),
      {
        errorFallback: "Failed to run FX revaluation.",
        onSuccess: async (res) => {
          setClosingRate("");
          onNotice(
            `Revaluation posted (Unrealized FX: ${formatIdr(res.unrealized_gain_loss_idr)}${res.journal_number ? ` · ${res.journal_number}` : ""}).`,
          );
          await onRefresh();
        },
      },
    );
  }

  function setSettleRate(txId: string, value: string) {
    setSettleRateById((prev) => ({ ...prev, [txId]: value }));
  }

  return {
    effectiveTxBranchId,
    setSelectedBranchId,
    direction,
    setDirection,
    refCode,
    setRefCode,
    counterparty,
    setCounterparty,
    currency,
    setCurrency,
    amount,
    setAmount,
    bookingRate,
    setBookingRate,
    settleRateById,
    setSettleRate,
    effectiveRevalBranchId,
    setRevalBranchId,
    revalCurrency,
    setRevalCurrency,
    closingRate,
    setClosingRate,
    busy,
    handleCreateTx,
    handleSettle,
    handleReval,
  };
}
