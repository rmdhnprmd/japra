"use client";

import type { PosCrmCustomerDto } from "@japra/api-contract";
import { PosBadge } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { lookupPosCrmCustomers, type PosCredentials } from "@/lib/pos/posApiClient";
import { User, X } from "lucide-react";
import { useState } from "react";

interface CrmCustomerPickerProps {
  isOnline: boolean;
  credentials: PosCredentials;
  selectedCustomer: PosCrmCustomerDto | null;
  onSelectCustomer: (customer: PosCrmCustomerDto | null) => void;
}

export function CrmCustomerPicker({
  isOnline,
  credentials,
  selectedCustomer,
  onSelectCustomer,
}: CrmCustomerPickerProps) {
  const m = usePosMessages();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PosCrmCustomerDto[]>([]);

  async function handleSearch(nextQuery: string) {
    setQuery(nextQuery);
    if (!isOnline || nextQuery.trim().length < 2) {
      setResults([]);
      return;
    }
    const res = await lookupPosCrmCustomers(credentials, nextQuery.trim());
    if (res.ok) {
      setResults(res.data.data ?? []);
    }
  }

  return (
    <div className="relative">
      {selectedCustomer ? (
        <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-accent-border bg-accent-soft px-3 py-2 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <User className="size-4 shrink-0 text-accent" aria-hidden />
            <span className="truncate font-semibold text-ink">{selectedCustomer.name}</span>
            {selectedCustomer.loyalty_tier_name ? (
              <PosBadge tone="info" mono={false}>
                {selectedCustomer.loyalty_tier_name}
              </PosBadge>
            ) : null}
            <PosBadge tone="positive">
              {selectedCustomer.loyalty_points} poin
            </PosBadge>
          </div>
          <button
            type="button"
            onClick={() => onSelectCustomer(null)}
            aria-label="Hapus pelanggan CRM"
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted transition hover:bg-surface hover:text-danger"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : (
        <div className="flex min-h-11 items-center gap-2.5 rounded-xl border border-line-strong bg-bg px-3 text-xs focus-within:border-accent focus-within:ring-2 focus-within:ring-accent-soft">
          <User className="size-4 shrink-0 text-muted" aria-hidden />
          <label htmlFor="pos-crm-search" className="sr-only">
            Pelanggan CRM
          </label>
          <input
            id="pos-crm-search"
            disabled={!isOnline}
            placeholder={
              isOnline ? m.pos.register.customerOnlineOnly : m.pos.register.customerOfflineDisabled
            }
            value={query}
            onChange={(e) => void handleSearch(e.target.value)}
            className="w-full bg-transparent text-xs text-ink placeholder:text-muted/80 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
          />
        </div>
      )}

      {results.length > 0 ? (
        <div className="absolute z-20 mt-1.5 max-h-52 w-full overflow-y-auto rounded-xl border border-line-strong bg-surface p-1 shadow-[var(--shadow-elevated)]">
          {results.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => {
                onSelectCustomer(customer);
                setResults([]);
                setQuery("");
              }}
              className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition hover:bg-surface-2"
            >
              <span className="truncate font-medium text-ink">
                {customer.name}
                {customer.phone_number ? (
                  <span className="ml-1.5 font-mono text-xs text-muted">
                    {customer.phone_number}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 font-mono text-xs font-semibold text-accent tabular-nums">
                {customer.loyalty_points} poin
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
