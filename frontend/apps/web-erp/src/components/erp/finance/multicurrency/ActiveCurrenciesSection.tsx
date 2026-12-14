"use client";

import type { TenantCurrencyRecord } from "@japra/api-contract";
import { Coins, Pencil, Plus, Power, PowerOff } from "lucide-react";
import {
  formatRateId,
  pluralize,
} from "@/components/erp/finance/multicurrency/multiCurrencyUtils";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpLedgerPanel } from "@/components/erp/shared/ui/ErpLedgerPanel";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

interface ActiveCurrenciesSectionProps {
  currencies: TenantCurrencyRecord[];
  canMutate: boolean;
  onOpenAddModal: () => void;
  onEditCurrency?: (currency: TenantCurrencyRecord) => void;
  onToggleCurrencyStatus?: (currency: TenantCurrencyRecord) => void;
}

/**
 * Unboxed ledger-style list of workspace currencies using ErpLedgerPanel.
 */
export function ActiveCurrenciesSection({
  currencies,
  canMutate,
  onOpenAddModal,
  onEditCurrency,
  onToggleCurrencyStatus,
}: ActiveCurrenciesSectionProps) {
  return (
    <section
      className="space-y-4 lg:col-span-5"
      aria-labelledby="mc-currencies-heading"
    >
      <ErpSectionHeader
        id="mc-currencies-heading"
        title="Workspace currencies"
        description="Base and foreign currencies enabled for posting."
        meta={pluralize(currencies.length, "currency", "currencies")}
        actions={
          canMutate ? (
            <ErpButton
              type="button"
              variant="secondary"
              size="xs"
              onClick={onOpenAddModal}
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Add</span>
            </ErpButton>
          ) : undefined
        }
      />

      {currencies.length === 0 ? (
        <ErpEmptyState
          icon={Coins}
          title="No currencies configured"
          description="Register foreign currencies alongside base IDR to record exchange rates and multi-currency positions."
          actions={
            canMutate ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenAddModal}
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Add Currency</span>
              </ErpButton>
            ) : undefined
          }
        />
      ) : (
        <ErpLedgerPanel>
          <ul className="divide-y divide-line">
            {currencies.map((c) => {
              const isMutableRow =
                canMutate && !c.is_base && c.id !== "base-idr";
              const items: ErpRowActionItem[] = [];
              if (isMutableRow && onEditCurrency) {
                items.push({
                  id: "edit",
                  label: "Edit Currency",
                  icon: Pencil,
                  onSelect: () => onEditCurrency(c),
                });
              }
              if (isMutableRow && onToggleCurrencyStatus) {
                items.push({
                  id: "toggle-status",
                  label: c.is_active ? "Deactivate Currency" : "Activate Currency",
                  icon: c.is_active ? PowerOff : Power,
                  tone: c.is_active ? "danger" : "accent",
                  onSelect: () => onToggleCurrencyStatus(c),
                });
              }

              return (
                <li
                  key={c.currency_code}
                  className="flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-surface-2/40 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-7 w-12 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2/70 font-mono text-xs font-semibold text-ink">
                      {c.currency_code}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-medium text-ink">
                          {c.name}
                        </p>
                        {!c.is_active ? (
                          <span className="shrink-0 rounded-full bg-surface-2 px-1.5 py-px text-[10px] font-medium text-muted">
                            Inactive
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-muted">
                        {c.symbol ? `Symbol ${c.symbol} · ` : ""}
                        {c.decimal_places} decimals
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <div className="text-right">
                      <p className="font-mono text-xs font-medium tabular-nums text-ink">
                        {c.is_base
                          ? "1 (Base)"
                          : c.latest_rate_to_idr !== null
                            ? `Rp ${formatRateId(c.latest_rate_to_idr)}`
                            : "No rate"}
                      </p>
                      {!c.is_base && c.latest_rate_to_idr !== null ? (
                        <p className="text-[10.5px] text-muted">Latest rate</p>
                      ) : null}
                    </div>
                    <ErpStatusBadge tone={c.is_base ? "lavender" : "surface"}>
                      {c.is_base ? "Base" : "Foreign"}
                    </ErpStatusBadge>
                    {items.length > 0 ? (
                      <ErpRowActionMenu
                        ariaLabel={`Actions for ${c.currency_code}`}
                        items={items}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </ErpLedgerPanel>
      )}
    </section>
  );
}
