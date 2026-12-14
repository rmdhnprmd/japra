"use client";

import type { FxDirection } from "@japra/api-contract";
import { useCallback } from "react";
import {
  createFxTransaction,
  runFxRevaluation,
  settleFxTransaction,
} from "@/lib/workspace/client/multiCurrencyClient";
import { formatIdr } from "@/lib/workspace/formatters";

export interface BookFxPositionInput {
  branch_id: string;
  direction: FxDirection;
  reference_code: string;
  counterparty_name?: string;
  currency_code: string;
  foreign_amount: number;
  booking_rate?: number;
}

export interface PostFxRevaluationInput {
  branch_id: string;
  currency_code: string;
  closing_rate?: number;
}

type RunAsyncAction = <TData>(
  action: () => Promise<TData>,
  options: {
    errorFallback: string;
    onSuccess?: (result: TData) => Promise<void> | void;
    onError?: (message: string) => void;
  },
) => Promise<TData | null>;

interface UseFxPositionActionsParams {
  runAction: RunAsyncAction;
  handleNotice: (msg: string) => void;
  reload: () => Promise<void>;
}

export function useFxPositionActions({
  runAction,
  handleNotice,
  reload,
}: UseFxPositionActionsParams) {
  const bookFxPosition = useCallback(
    async (input: BookFxPositionInput): Promise<boolean> => {
      let ok = false;
      await runAction(
        () =>
          createFxTransaction({
            branch_id: input.branch_id,
            direction: input.direction,
            reference_code: input.reference_code.trim(),
            counterparty_name: input.counterparty_name?.trim() || undefined,
            currency_code: input.currency_code.trim().toUpperCase(),
            foreign_amount: input.foreign_amount,
            booking_rate: input.booking_rate,
          }),
        {
          errorFallback: "Failed to book FX position.",
          onSuccess: async () => {
            ok = true;
            handleNotice("Foreign-currency exposure recorded.");
            await reload();
          },
        },
      );
      return ok;
    },
    [handleNotice, reload, runAction],
  );

  const settleFxPosition = useCallback(
    async (txId: string, settlementRate?: number): Promise<boolean> => {
      let ok = false;
      await runAction(
        () =>
          settleFxTransaction(txId, {
            settlement_rate: settlementRate,
          }),
        {
          errorFallback: "Failed to settle FX transaction.",
          onSuccess: async (res) => {
            ok = true;
            handleNotice(
              `Settled (Realized FX: ${formatIdr(res.realized_gain_loss_idr)}${res.journal_number ? ` · ${res.journal_number}` : ""}).`,
            );
            await reload();
          },
        },
      );
      return ok;
    },
    [handleNotice, reload, runAction],
  );

  const postFxRevaluation = useCallback(
    async (input: PostFxRevaluationInput): Promise<boolean> => {
      let ok = false;
      await runAction(
        () =>
          runFxRevaluation({
            branch_id: input.branch_id,
            currency_code: input.currency_code.trim().toUpperCase(),
            closing_rate: input.closing_rate,
          }),
        {
          errorFallback: "Failed to run FX revaluation.",
          onSuccess: async (res) => {
            ok = true;
            handleNotice(
              `Revaluation posted (Unrealized FX: ${formatIdr(res.unrealized_gain_loss_idr)}${res.journal_number ? ` · ${res.journal_number}` : ""}).`,
            );
            await reload();
          },
        },
      );
      return ok;
    },
    [handleNotice, reload, runAction],
  );

  return {
    bookFxPosition,
    settleFxPosition,
    postFxRevaluation,
  };
}
