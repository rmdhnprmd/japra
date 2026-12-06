"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ConsolidationTab } from "./ConsolidationTab";
import { CurrenciesAndRatesTab } from "./CurrenciesAndRatesTab";
import { FxGainLossTab } from "./FxGainLossTab";
import { MultiCurrencyKpiStrip } from "./MultiCurrencyKpiStrip";
import {
  type MultiCurrencyTab,
  useMultiCurrencyWorkspace,
} from "./useMultiCurrencyWorkspace";

export function MultiCurrencyWorkspace() {
  const {
    branchParam,
    feedback,
    activeTab,
    setTab,
    overview,
    currencies,
    rates,
    transactions,
    revaluations,
    consolidation,
    canMutate,
    canViewConsolidation,
    branches,
    loading,
    reload,
    handleNotice,
    handleError,
    handleRefresh,
  } = useMultiCurrencyWorkspace();

  const tabItems: Array<{
    key: MultiCurrencyTab;
    label: string;
    count?: number;
  }> = [
    {
      key: "rates",
      label: "Currencies & Exchange Rates",
      count: currencies.length || undefined,
    },
    {
      key: "fx",
      label: "FX Gain/Loss & Revaluation",
      count: overview?.open_fx_positions_count || undefined,
    },
    ...(canViewConsolidation
      ? [
          {
            key: "consolidation" as const,
            label: "Inter-branch Consolidation",
          },
        ]
      : []),
  ];

  return (
    <ErpListWorkspaceShell<MultiCurrencyTab>
      title="Multi-Currency & Inter-branch Consolidation"
      description="Manage foreign currencies, effective-dated exchange rates, PSAK 10 realized/unrealized FX gain-loss journals, and multi-branch consolidation."
      headerActions={
        <ErpRefreshButton refreshing={loading} onClick={() => void handleRefresh()} />
      }
      subNav={<FinanceSubNav />}
      tabs={{
        ariaLabel: "Multi-currency and consolidation sections",
        activeKey: activeTab,
        onChange: setTab,
        items: tabItems,
      }}
      feedback={feedback}
      beforeContent={
        overview ? <MultiCurrencyKpiStrip overview={overview} /> : null
      }
      loading={loading}
      loadingMessage="Loading Multi-Currency & Consolidation workspace..."
      className="space-y-6"
    >
      {activeTab === "rates" ? (
        <CurrenciesAndRatesTab
          currencies={currencies}
          rates={rates}
          canMutate={canMutate}
          onRefresh={reload}
          onNotice={handleNotice}
          onError={handleError}
        />
      ) : activeTab === "fx" ? (
        <FxGainLossTab
          branches={branches}
          activeBranchId={branchParam}
          currencies={currencies}
          transactions={transactions}
          revaluations={revaluations}
          canMutate={canMutate}
          onRefresh={reload}
          onNotice={handleNotice}
          onError={handleError}
        />
      ) : canViewConsolidation ? (
        <ConsolidationTab
          currencies={currencies}
          initialReport={consolidation}
          onError={handleError}
        />
      ) : null}
    </ErpListWorkspaceShell>
  );
}
