"use client";

import type {
  ExchangeRateRecord,
  FxTransactionRecord,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { useState } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpTabBar } from "@/components/erp/shared/navigation/ErpTabBar";
import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpConfirmModal";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { ConsolidationTab } from "./ConsolidationTab";
import { CurrenciesAndRatesTab } from "./CurrenciesAndRatesTab";
import { CurrencyFormModal } from "./CurrencyFormModal";
import { ExchangeRateFormModal } from "./ExchangeRateFormModal";
import { FxGainLossTab } from "./FxGainLossTab";
import { FxPositionFormModal } from "./FxPositionFormModal";
import { FxRevaluationFormModal } from "./FxRevaluationFormModal";
import { MultiCurrencySummaryStrip } from "./MultiCurrencySummaryStrip";
import { SettleFxPositionModal } from "./SettleFxPositionModal";
import {
  type MultiCurrencyTab,
  useMultiCurrencyWorkspace,
} from "./useMultiCurrencyWorkspace";

const LOADING_MESSAGE = "Loading Multi-Currency & Consolidation workspace...";

function MultiCurrencyWorkspaceContent() {
  const ws = useMultiCurrencyWorkspace();
  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [editingCurrency, setEditingCurrency] =
    useState<TenantCurrencyRecord | null>(null);
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [editingRate, setEditingRate] = useState<ExchangeRateRecord | null>(
    null,
  );
  const [deletingRate, setDeletingRate] = useState<ExchangeRateRecord | null>(
    null,
  );
  const [positionModalOpen, setPositionModalOpen] = useState(false);
  const [revalModalOpen, setRevalModalOpen] = useState(false);
  const [settlingTx, setSettlingTx] = useState<FxTransactionRecord | null>(null);

  const tabItems: Array<{
    key: MultiCurrencyTab;
    label: string;
    count?: number;
  }> = [
    {
      key: "rates",
      label: "Currencies & Exchange Rates",
      count: ws.currencies.length || undefined,
    },
    {
      key: "fx",
      label: "FX Gain/Loss & Revaluation",
      count: ws.overview?.open_fx_positions_count || undefined,
    },
    ...(ws.canViewConsolidation
      ? [
          {
            key: "consolidation" as const,
            label: "Inter-branch Consolidation",
          },
        ]
      : []),
  ];

  const overlays = ws.canMutate ? (
    <>
      <CurrencyFormModal
        open={currencyModalOpen}
        editingCurrency={editingCurrency}
        onClose={() => {
          setCurrencyModalOpen(false);
          setEditingCurrency(null);
        }}
        submitting={ws.submitting}
        onSubmit={ws.saveCurrency}
      />
      <ExchangeRateFormModal
        open={rateModalOpen}
        editingRate={editingRate}
        onClose={() => {
          setRateModalOpen(false);
          setEditingRate(null);
        }}
        submitting={ws.submitting}
        foreignCurrencies={ws.foreignCurrencies}
        onSubmit={ws.saveExchangeRate}
      />
      <ErpConfirmModal
        open={Boolean(deletingRate)}
        onClose={() => setDeletingRate(null)}
        ariaLabel="Delete exchange rate"
        eyebrow="Delete Exchange Rate"
        eyebrowTone="danger"
        title={
          deletingRate
            ? `Delete ${deletingRate.from_currency}/${deletingRate.to_currency} (${deletingRate.effective_date})?`
            : "Delete Exchange Rate?"
        }
        submitting={ws.submitting}
        confirmLabel={ws.submitting ? "Deleting..." : "Delete Rate"}
        confirmTone="danger"
        onConfirm={() => {
          if (!deletingRate) return;
          void ws.removeExchangeRate(deletingRate).then((ok) => {
            if (ok) {
              setDeletingRate(null);
            }
          });
        }}
      >
        <p className="text-muted">
          Deleting this effective-dated rate cannot be undone. Rates already referenced by
          posted FX transactions or revaluations are protected and cannot be removed.
        </p>
      </ErpConfirmModal>
      <FxPositionFormModal
        open={positionModalOpen}
        onClose={() => setPositionModalOpen(false)}
        submitting={ws.submitting}
        branches={ws.branches}
        activeBranchId={ws.branchParam}
        foreignCurrencies={ws.foreignCurrencies}
        onSubmit={ws.bookFxPosition}
      />
      <FxRevaluationFormModal
        open={revalModalOpen}
        onClose={() => setRevalModalOpen(false)}
        submitting={ws.submitting}
        branches={ws.branches}
        activeBranchId={ws.branchParam}
        foreignCurrencies={ws.foreignCurrencies}
        onSubmit={ws.postFxRevaluation}
      />
      <SettleFxPositionModal
        transaction={settlingTx}
        onClose={() => setSettlingTx(null)}
        submitting={ws.submitting}
        onSettle={ws.settleFxPosition}
      />
    </>
  ) : undefined;

  return (
    <ErpListWorkspaceShell
      title="Multi-Currency & FX"
      description="Foreign currencies, effective-dated exchange rates, PSAK 10 FX gain/loss journals, and inter-branch consolidation."
      subNav={<FinanceSubNav />}
      feedback={ws.feedback}
      loading={ws.loading}
      loadingMessage={LOADING_MESSAGE}
      overlays={overlays}
      className="space-y-6"
    >
      <div className="space-y-10">
        {ws.overview ? (
          <MultiCurrencySummaryStrip
            overview={ws.overview}
            foreignCount={ws.foreignCurrencies.length}
          />
        ) : null}

        <div className="space-y-6">
          <ErpTabBar<MultiCurrencyTab>
            ariaLabel="Multi-currency and consolidation sections"
            activeKey={ws.activeTab}
            onChange={ws.setTab}
            items={tabItems}
            actions={
              <ErpRefreshButton
                refreshing={ws.loading}
                onClick={() => void ws.handleRefresh()}
                label={null}
                ariaLabel="Refresh"
                rounded="xl"
                className="size-9 px-0"
              />
            }
          />

          {ws.activeTab === "rates" ? (
            <CurrenciesAndRatesTab
              currencies={ws.currencies}
              rates={ws.rates}
              canMutate={ws.canMutate}
              syncingJisdor={ws.syncingJisdor}
              onSyncBiJisdor={() => {
                void ws.syncBiJisdor();
              }}
              onOpenCurrencyModal={() => {
                setEditingCurrency(null);
                setCurrencyModalOpen(true);
              }}
              onOpenRateModal={() => {
                setEditingRate(null);
                setRateModalOpen(true);
              }}
              onEditCurrency={(c) => {
                setEditingCurrency(c);
                setCurrencyModalOpen(true);
              }}
              onToggleCurrencyStatus={(c) => {
                void ws.toggleCurrencyStatus(c);
              }}
              onEditRate={(r) => {
                setEditingRate(r);
                setRateModalOpen(true);
              }}
              onDeleteRate={(r) => setDeletingRate(r)}
            />
          ) : ws.activeTab === "fx" ? (
            <FxGainLossTab
              transactions={ws.transactions}
              revaluations={ws.revaluations}
              canMutate={ws.canMutate}
              onOpenBookModal={() => setPositionModalOpen(true)}
              onOpenRevalModal={() => setRevalModalOpen(true)}
              onSelectSettle={setSettlingTx}
            />
          ) : ws.canViewConsolidation ? (
            <ConsolidationTab
              currencies={ws.currencies}
              initialReport={ws.consolidation}
              onError={ws.handleError}
            />
          ) : null}
        </div>
      </div>
    </ErpListWorkspaceShell>
  );
}

export function MultiCurrencyWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage={LOADING_MESSAGE}>
      <MultiCurrencyWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
