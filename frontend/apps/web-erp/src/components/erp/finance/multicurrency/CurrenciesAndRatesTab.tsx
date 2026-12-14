"use client";

import type {
  ExchangeRateRecord,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { ActiveCurrenciesSection } from "./ActiveCurrenciesSection";
import { ExchangeRatesSection } from "./ExchangeRatesSection";

interface CurrenciesAndRatesTabProps {
  currencies: TenantCurrencyRecord[];
  rates: ExchangeRateRecord[];
  canMutate: boolean;
  syncingJisdor?: boolean;
  onSyncBiJisdor?: () => void;
  onOpenCurrencyModal: () => void;
  onOpenRateModal: () => void;
  onEditCurrency?: (currency: TenantCurrencyRecord) => void;
  onToggleCurrencyStatus?: (currency: TenantCurrencyRecord) => void;
  onEditRate?: (rate: ExchangeRateRecord) => void;
  onDeleteRate?: (rate: ExchangeRateRecord) => void;
}

export function CurrenciesAndRatesTab({
  currencies,
  rates,
  canMutate,
  syncingJisdor,
  onSyncBiJisdor,
  onOpenCurrencyModal,
  onOpenRateModal,
  onEditCurrency,
  onToggleCurrencyStatus,
  onEditRate,
  onDeleteRate,
}: CurrenciesAndRatesTabProps) {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-12">
      <ActiveCurrenciesSection
        currencies={currencies}
        canMutate={canMutate}
        onOpenAddModal={onOpenCurrencyModal}
        onEditCurrency={onEditCurrency}
        onToggleCurrencyStatus={onToggleCurrencyStatus}
      />
      <ExchangeRatesSection
        rates={rates}
        canMutate={canMutate}
        syncingJisdor={syncingJisdor}
        onSyncBiJisdor={onSyncBiJisdor}
        onOpenAddModal={onOpenRateModal}
        onEditRate={onEditRate}
        onDeleteRate={onDeleteRate}
      />
    </div>
  );
}
