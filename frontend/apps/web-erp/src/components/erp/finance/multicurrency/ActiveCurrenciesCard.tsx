"use client";

import type { TenantCurrencyRecord } from "@japra/api-contract";
import { Coins, Plus } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  ErpTableEmptyRow,
  ErpTableShell,
} from "@/components/erp/shared/ui/ErpTableShell";
import { upsertTenantCurrency } from "@/lib/workspace/client/multiCurrencyClient";

interface ActiveCurrenciesCardProps {
  currencies: TenantCurrencyRecord[];
  canMutate: boolean;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function ActiveCurrenciesCard({
  currencies,
  canMutate,
  onRefresh,
  onNotice,
  onError,
}: ActiveCurrenciesCardProps) {
  const [code, setCode] = useState("USD");
  const [name, setName] = useState("US Dollar");
  const [symbol, setSymbol] = useState("$");
  const { submitting: savingCurrency, runAction } = useErpAsyncAction(onError);

  async function handleAddCurrency(e: React.FormEvent) {
    e.preventDefault();
    const normalized = code.trim().toUpperCase();
    await runAction(
      () =>
        upsertTenantCurrency({
          currency_code: normalized,
          name: name.trim(),
          symbol: symbol.trim() || undefined,
          decimal_places: 2,
        }),
      {
        errorFallback: "Failed to save currency.",
        onSuccess: async () => {
          onNotice(`Currency ${normalized} saved.`);
          await onRefresh();
        },
      },
    );
  }

  return (
    <ErpFormSectionCard
      icon={Coins}
      title="Active Workspace Currencies"
      description="Configure foreign currencies used alongside base IDR."
      className="space-y-4"
    >
      {canMutate ? (
        <form
          onSubmit={handleAddCurrency}
          className="grid gap-3 border-b border-line pb-4 sm:grid-cols-12"
        >
          <ErpFormField
            htmlFor="mc-currency-code"
            label="Code"
            size="compact"
            required
            className="sm:col-span-3"
          >
            <ErpInput
              id="mc-currency-code"
              name="currency_code"
              sizeVariant="compact"
              mono
              value={code}
              onChange={(e) => setCode(e.target.value)}
              maxLength={3}
              placeholder="USD"
              className="uppercase"
              required
            />
          </ErpFormField>
          <ErpFormField
            htmlFor="mc-currency-name"
            label="Currency Name"
            size="compact"
            required
            className="sm:col-span-6"
          >
            <ErpInput
              id="mc-currency-name"
              name="name"
              sizeVariant="compact"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="US Dollar"
              required
            />
          </ErpFormField>
          <ErpFormField
            htmlFor="mc-currency-symbol"
            label="Symbol"
            size="compact"
            className="sm:col-span-3"
          >
            <ErpInput
              id="mc-currency-symbol"
              name="symbol"
              sizeVariant="compact"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="$"
            />
          </ErpFormField>
          <div className="flex justify-end sm:col-span-12">
            <ErpButton type="submit" size="sm" disabled={savingCurrency}>
              <Plus className="size-3.5" aria-hidden />
              <span>{savingCurrency ? "Saving..." : "Save Currency"}</span>
            </ErpButton>
          </div>
        </form>
      ) : null}

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Code</th>
            <th className="px-4 py-2.5">Name</th>
            <th className="px-4 py-2.5 text-right">Latest Rate (IDR)</th>
            <th className="px-4 py-2.5 text-right">Type</th>
          </tr>
        }
      >
        {currencies.length === 0 ? (
          <ErpTableEmptyRow
            colSpan={4}
            message="No currencies configured yet."
          />
        ) : (
          currencies.map((c) => (
            <tr key={c.currency_code} className="hover:bg-surface-2/60">
              <td className="px-4 py-2.5 font-mono font-semibold text-ink">
                {c.currency_code}
              </td>
              <td className="px-4 py-2.5 text-ink">
                {c.name}{" "}
                {c.symbol ? (
                  <span className="font-mono text-muted">({c.symbol})</span>
                ) : null}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-ink">
                {c.latest_rate_to_idr !== null
                  ? c.latest_rate_to_idr.toLocaleString("id-ID")
                  : "—"}
              </td>
              <td className="px-4 py-2.5 text-right">
                <ErpStatusBadge tone={c.is_base ? "lavender" : "surface"}>
                  {c.is_base ? "Base" : "Foreign"}
                </ErpStatusBadge>
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>
    </ErpFormSectionCard>
  );
}
