"use client";

import type {
  ExchangeRateRecord,
  ExchangeRateSource,
} from "@japra/api-contract";
import { ArrowLeftRight, Plus } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { upsertExchangeRate } from "@/lib/workspace/client/multiCurrencyClient";
import { formatDateId } from "@/lib/workspace/formatters";

const SOURCE_LABELS: Record<ExchangeRateSource, string> = {
  BI_JISDOR: "BI JISDOR",
  MANUAL: "Manual",
  API: "API Feed",
};

interface ExchangeRatesCardProps {
  rates: ExchangeRateRecord[];
  canMutate: boolean;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function ExchangeRatesCard({
  rates,
  canMutate,
  onRefresh,
  onNotice,
  onError,
}: ExchangeRatesCardProps) {
  const [fromCurrency, setFromCurrency] = useState("USD");
  const [rateValue, setRateValue] = useState("15800");
  const [effectiveDate, setEffectiveDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [source, setSource] = useState<ExchangeRateSource>("BI_JISDOR");
  const { submitting: savingRate, runAction } = useErpAsyncAction(onError);

  async function handleAddRate(e: React.FormEvent) {
    e.preventDefault();
    const normalized = fromCurrency.trim().toUpperCase();
    await runAction(
      () =>
        upsertExchangeRate({
          from_currency: normalized,
          to_currency: "IDR",
          rate: Number(rateValue),
          effective_date: effectiveDate,
          source,
        }),
      {
        errorFallback: "Failed to save exchange rate.",
        onSuccess: async () => {
          onNotice(`Exchange rate ${normalized}/IDR saved.`);
          await onRefresh();
        },
      },
    );
  }

  return (
    <ErpFormSectionCard
      icon={ArrowLeftRight}
      title="Effective-Dated Exchange Rates (to IDR)"
      description="Maintain BI JISDOR, manual, or API feed conversion rates."
      className="space-y-4"
    >
      {canMutate ? (
        <form
          onSubmit={handleAddRate}
          className="grid gap-3 border-b border-line pb-4 sm:grid-cols-2"
        >
          <ErpFormField
            htmlFor="mc-rate-from"
            label="From Currency"
            size="compact"
            required
          >
            <ErpInput
              id="mc-rate-from"
              name="from_currency"
              sizeVariant="compact"
              mono
              value={fromCurrency}
              onChange={(e) => setFromCurrency(e.target.value)}
              maxLength={3}
              placeholder="USD"
              className="uppercase"
              required
            />
          </ErpFormField>
          <ErpFormField
            htmlFor="mc-rate-value"
            label="Rate (1 Unit in IDR)"
            size="compact"
            required
          >
            <ErpInput
              id="mc-rate-value"
              name="rate"
              type="number"
              step="0.0001"
              min="0.0001"
              sizeVariant="compact"
              mono
              value={rateValue}
              onChange={(e) => setRateValue(e.target.value)}
              placeholder="15800"
              required
            />
          </ErpFormField>
          <ErpFormField
            htmlFor="mc-rate-date"
            label="Effective Date"
            size="compact"
            required
          >
            <ErpInput
              id="mc-rate-date"
              name="effective_date"
              type="date"
              sizeVariant="compact"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField
            htmlFor="mc-rate-source"
            label="Rate Source"
            size="compact"
          >
            <ErpSelect
              id="mc-rate-source"
              name="source"
              sizeVariant="compact"
              value={source}
              onChange={(e) => setSource(e.target.value as ExchangeRateSource)}
            >
              <option value="BI_JISDOR">BI JISDOR</option>
              <option value="MANUAL">Manual</option>
              <option value="API">API Feed</option>
            </ErpSelect>
          </ErpFormField>
          <div className="flex justify-end sm:col-span-2">
            <ErpButton type="submit" variant="cta" size="sm" disabled={savingRate}>
              <Plus className="size-3.5" aria-hidden />
              <span>{savingRate ? "Saving..." : "Save Exchange Rate"}</span>
            </ErpButton>
          </div>
        </form>
      ) : null}

      <ErpTableShell
        isEmpty={rates.length === 0}
        emptyMessage="No exchange rates recorded yet."
        head={
          <tr>
            <th className="px-4 py-2.5">Effective Date</th>
            <th className="px-4 py-2.5">Pair</th>
            <th className="px-4 py-2.5 text-right">Rate (IDR)</th>
            <th className="px-4 py-2.5 text-right">Source</th>
          </tr>
        }
      >
        {rates.map((r) => (
          <tr key={r.id} className="hover:bg-surface-2/60">
            <td className="px-4 py-2.5 text-muted">
              {formatDateId(r.effective_date)}
            </td>
            <td className="px-4 py-2.5 font-mono font-semibold text-ink">
              {r.from_currency}/{r.to_currency}
            </td>
            <td className="px-4 py-2.5 text-right font-mono text-ink">
              {r.rate.toLocaleString("id-ID")}
            </td>
            <td className="px-4 py-2.5 text-right">
              <ErpStatusBadge tone={r.source === "BI_JISDOR" ? "sky" : "surface"}>
                {SOURCE_LABELS[r.source] ?? r.source}
              </ErpStatusBadge>
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </ErpFormSectionCard>
  );
}
