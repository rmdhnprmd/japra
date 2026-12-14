"use client";

import type { FxTransactionRecord } from "@japra/api-contract";
import { Plus, Receipt } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  FX_STATUS_OPTIONS,
  type FxStatusFilter,
  formatForeignAmount,
  formatRateId,
  pluralize,
} from "@/components/erp/finance/multicurrency/multiCurrencyUtils";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpSegmentedControl } from "@/components/erp/shared/forms/ErpSegmentedControl";
import { useErpClientPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

interface FxTransactionsSectionProps {
  transactions: FxTransactionRecord[];
  canMutate: boolean;
  onOpenBookModal: () => void;
  onSelectSettle: (tx: FxTransactionRecord) => void;
}

/**
 * Unboxed filterable FX exposure & settlement ledger using ErpSectionHeader,
 * ErpSearchInput, ErpSegmentedControl, ErpEmptyState, and ErpTableShell.
 */
export function FxTransactionsSection({
  transactions,
  canMutate,
  onOpenBookModal,
  onSelectSettle,
}: FxTransactionsSectionProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<FxStatusFilter>("ALL");

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== "ALL" && tx.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        tx.reference_code.toLowerCase().includes(q) ||
        (tx.counterparty_name ?? "").toLowerCase().includes(q) ||
        tx.currency_code.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, statusFilter]);

  const isFiltered = search.trim().length > 0 || statusFilter !== "ALL";

  const { pagedItems, paginationProps, resetPage } = useErpClientPagination(
    filteredTransactions,
    {
      defaultPerPage: 10,
      itemLabel: "positions",
    },
  );

  function resetFilters() {
    resetPage();
    setSearch("");
    setStatusFilter("ALL");
  }

  return (
    <section className="space-y-4" aria-labelledby="mc-fx-ledger-heading">
      <ErpSectionHeader
        id="mc-fx-ledger-heading"
        title="FX exposure ledger"
        description="Open and settled foreign-currency AR/AP positions under PSAK 10."
        meta={
          isFiltered
            ? `${filteredTransactions.length} of ${pluralize(transactions.length, "position")}`
            : pluralize(transactions.length, "position")
        }
        actions={
          canMutate ? (
            <ErpButton
              type="button"
              variant="secondary"
              size="xs"
              onClick={onOpenBookModal}
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Book position</span>
            </ErpButton>
          ) : undefined
        }
      />

      {transactions.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <ErpSearchInput
            id="mc-fx-search"
            name="mc_fx_search"
            aria-label="Search FX positions by reference, counterparty, or currency"
            value={search}
            onChange={(e) => {
              resetPage();
              setSearch(e.target.value);
            }}
            placeholder="Search reference, counterparty, or currency..."
            containerClassName="w-full sm:max-w-xs"
          />
          <ErpSegmentedControl<FxStatusFilter>
            id="mc-fx-status-filter"
            ariaLabel="Filter FX positions by status"
            size="sm"
            className="w-auto"
            options={FX_STATUS_OPTIONS}
            value={statusFilter}
            onChange={(next) => {
              resetPage();
              setStatusFilter(next);
            }}
          />
        </div>
      ) : null}

      {filteredTransactions.length === 0 ? (
        <ErpEmptyState
          icon={Receipt}
          title={
            isFiltered
              ? "No matching FX positions"
              : "No FX positions booked yet"
          }
          description={
            isFiltered
              ? "Try adjusting your search query or status filter."
              : "Book open foreign-currency receivables or payables to track PSAK 10 realized and unrealized FX impact."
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
                onClick={onOpenBookModal}
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Book FX Position</span>
              </ErpButton>
            ) : undefined
          }
        />
      ) : (
        <ErpTableShell
          minWidthClassName="min-w-[740px]"
          pagination={paginationProps ?? null}
          head={
            <tr>
              <th scope="col" className="py-3 pl-4 pr-3">
                Reference / Party
              </th>
              <th scope="col" className="px-3 py-3">
                Type
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Foreign Amount
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Booking (IDR)
              </th>
              <th scope="col" className="px-3 py-3 text-right">
                Realized FX
              </th>
              <th scope="col" className="py-3 pl-3 pr-4 text-right">
                Status / Action
              </th>
            </tr>
          }
        >
          {pagedItems.map((tx) => (
            <tr key={tx.id} className="transition-colors hover:bg-surface-2/40">
              <td className="py-3 pl-4 pr-3">
                <p className="font-mono font-semibold text-ink">
                  {tx.reference_code}
                </p>
                {tx.counterparty_name ? (
                  <p className="text-[11px] text-muted">
                    {tx.counterparty_name}
                  </p>
                ) : null}
              </td>
              <td className="px-3 py-3">
                <ErpStatusBadge tone={tx.direction === "AR" ? "sky" : "peach"}>
                  {tx.direction}
                </ErpStatusBadge>
              </td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                {formatForeignAmount(tx.foreign_amount, tx.currency_code)}
              </td>
              <td className="px-3 py-3 text-right">
                <p className="font-mono tabular-nums text-ink">
                  {formatIdr(tx.booking_base_amount)}
                </p>
                <p className="font-mono text-[10.5px] tabular-nums text-muted">
                  @ {formatRateId(tx.booking_rate)}
                </p>
              </td>
              <td
                className={`px-3 py-3 text-right font-mono font-medium tabular-nums ${
                  tx.realized_gain_loss_idr === null
                    ? "text-muted"
                    : tx.realized_gain_loss_idr >= 0
                      ? "text-positive"
                      : "text-danger-ink"
                }`}
              >
                {tx.realized_gain_loss_idr !== null
                  ? formatIdr(tx.realized_gain_loss_idr)
                  : "—"}
              </td>
              <td className="py-3 pl-3 pr-4 text-right">
                {tx.status === "OPEN" && canMutate ? (
                  <div className="inline-flex items-center justify-end gap-2">
                    <ErpStatusBadge tone="warning">OPEN</ErpStatusBadge>
                    <ErpButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => onSelectSettle(tx)}
                    >
                      Settle
                    </ErpButton>
                  </div>
                ) : (
                  <div className="inline-flex flex-wrap items-center justify-end gap-2">
                    {tx.settlement_journal_entry_id ? (
                      <Link
                        href={`/finance/journals/${tx.settlement_journal_entry_id}`}
                        className="font-mono text-[11px] text-accent hover:underline"
                      >
                        Journal →
                      </Link>
                    ) : null}
                    <ErpStatusBadge
                      tone={tx.status === "OPEN" ? "warning" : "mint"}
                    >
                      {tx.status}
                    </ErpStatusBadge>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      )}
    </section>
  );
}
