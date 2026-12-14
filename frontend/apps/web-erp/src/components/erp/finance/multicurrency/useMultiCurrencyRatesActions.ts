"use client";

import type {
  ExchangeRateRecord,
  ExchangeRateSource,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { formatRateId } from "@/components/erp/finance/multicurrency/multiCurrencyUtils";
import {
  deleteExchangeRate,
  syncBiJisdorRates,
  updateExchangeRate,
  updateTenantCurrency,
  updateTenantCurrencyStatus,
  upsertExchangeRate,
  upsertTenantCurrency,
} from "@/lib/workspace/client/multiCurrencyClient";

export interface SaveCurrencyInput {
  currency_code: string;
  name: string;
  symbol?: string;
}

export interface SaveExchangeRateInput {
  from_currency: string;
  rate: number;
  effective_date: string;
  source: ExchangeRateSource;
}

type RunAsyncAction = <TData>(
  action: () => Promise<TData>,
  options: {
    errorFallback: string;
    onSuccess?: (result: TData) => Promise<void> | void;
    onError?: (message: string) => void;
  },
) => Promise<TData | null>;

interface UseMultiCurrencyRatesActionsParams {
  runAction: RunAsyncAction;
  handleNotice: (msg: string) => void;
  handleError: (msg: string) => void;
  reload: () => Promise<void>;
}

export function useMultiCurrencyRatesActions({
  runAction,
  handleNotice,
  handleError,
  reload,
}: UseMultiCurrencyRatesActionsParams) {
  const [syncingJisdor, setSyncingJisdor] = useState(false);

  const saveCurrency = useCallback(
    async (input: SaveCurrencyInput, editingId?: string): Promise<boolean> => {
      const normalized = input.currency_code.trim().toUpperCase();
      let ok = false;
      await runAction(
        () =>
          editingId
            ? updateTenantCurrency(editingId, {
                name: input.name.trim(),
                symbol: input.symbol?.trim() || undefined,
                decimal_places: 2,
              })
            : upsertTenantCurrency({
                currency_code: normalized,
                name: input.name.trim(),
                symbol: input.symbol?.trim() || undefined,
                decimal_places: 2,
              }),
        {
          errorFallback: "Failed to save currency.",
          onSuccess: async () => {
            ok = true;
            handleNotice(
              editingId
                ? `Currency ${normalized} updated.`
                : `Currency ${normalized} saved.`,
            );
            await reload();
          },
        },
      );
      return ok;
    },
    [handleNotice, reload, runAction],
  );

  const toggleCurrencyStatus = useCallback(
    async (currency: TenantCurrencyRecord): Promise<boolean> => {
      const nextActive = !currency.is_active;
      let ok = false;
      await runAction(
        () => updateTenantCurrencyStatus(currency.id, nextActive),
        {
          errorFallback: "Failed to update currency status.",
          onSuccess: async () => {
            ok = true;
            handleNotice(
              nextActive
                ? `Currency ${currency.currency_code} activated.`
                : `Currency ${currency.currency_code} deactivated.`,
            );
            await reload();
          },
        },
      );
      return ok;
    },
    [handleNotice, reload, runAction],
  );

  const saveExchangeRate = useCallback(
    async (
      input: SaveExchangeRateInput,
      editingRateId?: string,
    ): Promise<boolean> => {
      const normalized = input.from_currency.trim().toUpperCase();
      let ok = false;
      await runAction(
        () =>
          editingRateId
            ? updateExchangeRate(editingRateId, {
                rate: input.rate,
                effective_date: input.effective_date,
                source: input.source,
              })
            : upsertExchangeRate({
                from_currency: normalized,
                to_currency: "IDR",
                rate: input.rate,
                effective_date: input.effective_date,
                source: input.source,
              }),
        {
          errorFallback: "Failed to save exchange rate.",
          onSuccess: async () => {
            ok = true;
            handleNotice(
              editingRateId
                ? `Exchange rate ${normalized}/IDR updated.`
                : `Exchange rate ${normalized}/IDR saved.`,
            );
            await reload();
          },
        },
      );
      return ok;
    },
    [handleNotice, reload, runAction],
  );

  const removeExchangeRate = useCallback(
    async (rate: ExchangeRateRecord): Promise<boolean> => {
      let ok = false;
      await runAction(() => deleteExchangeRate(rate.id), {
        errorFallback: "Failed to delete exchange rate.",
        onSuccess: async () => {
          ok = true;
          handleNotice(
            `Exchange rate ${rate.from_currency}/${rate.to_currency} (${rate.effective_date}) deleted.`,
          );
          await reload();
        },
      });
      return ok;
    },
    [handleNotice, reload, runAction],
  );

  const syncBiJisdor = useCallback(async (): Promise<boolean> => {
    if (syncingJisdor) return false;
    setSyncingJisdor(true);
    try {
      const res = await syncBiJisdorRates();
      handleNotice(
        `Synced BI JISDOR ${res.currency_code}/IDR: Rp ${formatRateId(res.rate)} (${res.effective_date}).`,
      );
      await reload();
      return true;
    } catch (err) {
      handleError(
        err instanceof Error
          ? err.message
          : "Failed to sync BI JISDOR exchange rate.",
      );
      return false;
    } finally {
      setSyncingJisdor(false);
    }
  }, [handleError, handleNotice, reload, syncingJisdor]);

  return {
    syncingJisdor,
    saveCurrency,
    toggleCurrencyStatus,
    saveExchangeRate,
    removeExchangeRate,
    syncBiJisdor,
  };
}
