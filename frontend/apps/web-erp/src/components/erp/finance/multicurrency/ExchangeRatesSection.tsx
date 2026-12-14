"use client";

import type { ExchangeRateRecord } from "@japra/api-contract";
import { ArrowLeftRight, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  EXCHANGE_RATE_SOURCE_LABELS,
  EXCHANGE_RATE_SOURCE_OPTIONS,
  type ExchangeRateSourceFilter,
  formatRateId,
  pluralize,
} from "@/components/erp/finance/multicurrency/multiCurrencyUtils";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpSegmentedControl } from "@/components/erp/shared/forms/ErpSegmentedControl";
import { useErpClientPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId } from "@/lib/workspace/formatters";

interface ExchangeRatesSectionProps {
  rates: ExchangeRateRecord[];
  canMutate: boolean;
  syncingJisdor?: boolean;
  onSyncBiJisdor?: () => void;
  onOpenAddModal: () => void;
  onEditRate?: (rate: ExchangeRateRecord) => void;
  onDeleteRate?: (rate: ExchangeRateRecord) => void;
}

/**
 * Unboxed filterable register of effective-dated exchange rates with
 * client-side search, source filter, and embedded table pagination.
 */
export function ExchangeRatesSection({
  rates,
  canMutate,
  syncingJisdor = false,
  onSyncBiJisdor,
  onOpenAddModal,
  onEditRate,
  onDeleteRate,
}: ExchangeRatesSectionProps) {
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] =
    useState<ExchangeRateSourceFilter>("ALL");

  const filteredRates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rates.filter((r) => {
      if (sourceFilter !== "ALL" && r.source !== sourceFilter) {
        return false;
      }
      if (!q) return true;
      const pair = `${r.from_currency}/${r.to_currency}`.toLowerCase();
      return (
        pair.includes(q) ||
        r.from_currency.toLowerCase().includes(q) ||
        r.effective_date.toLowerCase().includes(q)
      );
    });
  }, [rates, search, sourceFilter]);

  const isFiltered = search.trim().length > 0 || sourceFilter !== "ALL";

  const { pagedItems, paginationProps, resetPage } = useErpClientPagination(
    filteredRates,
    {
      defaultPerPage: 8,
      itemLabel: "rates",
    },
  );

  function resetFilters() {
    resetPage();
    setSearch("");
    setSourceFilter("ALL");
  }

  return (
    <section
      className="space-y-4 lg:col-span-7"
      aria-labelledby="mc-rates-heading"
    >
      <ErpSectionHeader
        id="mc-rates-heading"
        title="Exchange rates"
        description="Effective-dated conversion rates to base IDR."
        meta={
          isFiltered
            ? `${filteredRates.length} of ${pluralize(rates.length, "rate")}`
            : pluralize(rates.length, "rate")
        }
        actions={
          canMutate ? (
            <div className="flex flex-wrap items-center gap-2">
              {onSyncBiJisdor ? (
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={onSyncBiJisdor}
                  disabled={syncingJisdor}
                >
                  <RefreshCw
                    className={`size-3.5${syncingJisdor ? " animate-spin" : ""}`}
                    aria-hidden
                  />
                  <span>{syncingJisdor ? "Syncing..." : "Sync BI JISDOR"}</span>
                </ErpButton>
              ) : null}
              <ErpButton
                type="button"
                variant="secondary"
                size="xs"
                onClick={onOpenAddModal}
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Record rate</span>
              </ErpButton>
            </div>
          ) : undefined
        }
      />

      {rates.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <ErpSearchInput
            id="mc-rates-search"
            name="mc_rates_search"
            aria-label="Search exchange rates by currency or date"
            value={search}
            onChange={(e) => {
              resetPage();
              setSearch(e.target.value);
            }}
            placeholder="Search currency (e.g. USD)..."
            containerClassName="w-full sm:max-w-xs"
          />
          <ErpSegmentedControl<ExchangeRateSourceFilter>
            id="mc-rates-source-filter"
            ariaLabel="Filter exchange rates by source"
            size="sm"
            className="w-auto"
            options={EXCHANGE_RATE_SOURCE_OPTIONS}
            value={sourceFilter}
            onChange={(next) => {
              resetPage();
              setSourceFilter(next);
            }}
          />
        </div>
      ) : null}

      {filteredRates.length === 0 ? (
        <ErpEmptyState
          icon={ArrowLeftRight}
          title={
            isFiltered
              ? "No matching exchange rates"
              : "No exchange rates recorded"
          }
          description={
            isFiltered
              ? "Try adjusting your currency search or rate source filter."
              : "Record effective-dated BI JISDOR, manual, or API conversion rates against IDR."
          }
          actions={
            isFiltered ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={resetFilters}
              >
                Clear filters
              </ErpButton>
            ) : canMutate ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenAddModal}
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Record Exchange Rate</span>
              </ErpButton>
            ) : undefined
          }
        />
      ) : (
        <ErpTableShell
          minWidthClassName="min-w-[520px]"
          pagination={paginationProps ?? null}
          head={
            <tr>
              <th scope="col" className="py-3 pl-4 pr-3">
                Effective Date
              </th>
              <th scope="col" className="px-3 py-3">
                Pair
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Rate (IDR)
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Source
              </th>
              {canMutate ? (
                <th scope="col" className="py-3 pl-2 pr-4 text-right">
                  Actions
                </th>
              ) : null}
            </tr>
          }
        >
          {pagedItems.map((r) => {
            const items: ErpRowActionItem[] = [];
            if (canMutate && onEditRate) {
              items.push({
                id: "edit",
                label: "Edit Rate",
                icon: Pencil,
                onSelect: () => onEditRate(r),
              });
            }
            if (canMutate && onDeleteRate) {
              items.push({
                id: "delete",
                label: "Delete Rate",
                icon: Trash2,
                tone: "danger",
                onSelect: () => onDeleteRate(r),
              });
            }

            return (
              <tr key={r.id} className="transition-colors hover:bg-surface-2/40">
                <td className="py-3 pl-4 pr-3 text-muted tabular-nums">
                  {formatDateId(r.effective_date)}
                </td>
                <td className="px-3 py-3 font-mono font-semibold text-ink">
                  {r.from_currency}/{r.to_currency}
                </td>
                <td className="px-3 py-3 text-right font-mono font-medium tabular-nums text-ink">
                  {formatRateId(r.rate)}
                </td>
                <td className="px-3 py-3 text-right">
                  <ErpStatusBadge
                    tone={r.source === "BI_JISDOR" ? "sky" : "surface"}
                  >
                    {EXCHANGE_RATE_SOURCE_LABELS[r.source] ?? r.source}
                  </ErpStatusBadge>
                </td>
                {canMutate ? (
                  <td className="py-3 pl-2 pr-4 text-right">
                    {items.length > 0 ? (
                      <ErpRowActionMenu
                        ariaLabel={`Actions for ${r.from_currency}/${r.to_currency} on ${r.effective_date}`}
                        items={items}
                      />
                    ) : null}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </ErpTableShell>
      )}
    </section>
  );
}
