"use client";

import type {
  ExchangeRateRecord,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { ActiveCurrenciesCard } from "./ActiveCurrenciesCard";
import { ExchangeRatesCard } from "./ExchangeRatesCard";

interface Props {
  currencies: TenantCurrencyRecord[];
  rates: ExchangeRateRecord[];
  canMutate: boolean;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function CurrenciesAndRatesTab({
  currencies,
  rates,
  canMutate,
  onRefresh,
  onNotice,
  onError,
}: Props) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <ActiveCurrenciesCard
        currencies={currencies}
        canMutate={canMutate}
        onRefresh={onRefresh}
        onNotice={onNotice}
        onError={onError}
      />
      <ExchangeRatesCard
        rates={rates}
        canMutate={canMutate}
        onRefresh={onRefresh}
        onNotice={onNotice}
        onError={onError}
      />
    </div>
  );
}
