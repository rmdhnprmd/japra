"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";
import { resolveTransactionCurrencyRate } from "@/lib/workspace/client/multiCurrencyClient";

const SUPPORTED_CURRENCIES = ["IDR", "USD", "SGD", "EUR", "JPY", "AUD", "CNY"];

interface CurrencyRateSelectorProps {
  currencyCode: string;
  exchangeRate: string;
  transactionDate?: string;
  foreignTotal?: number;
  onChange: (next: { currencyCode: string; exchangeRate: string }) => void;
  idPrefix?: string;
}

export function CurrencyRateSelector({
  currencyCode,
  exchangeRate,
  transactionDate,
  foreignTotal,
  onChange,
  idPrefix = "fx",
}: CurrencyRateSelectorProps) {
  const [fetching, setFetching] = useState(false);
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);
  const [rateError, setRateError] = useState<string | null>(null);

  const normalizedCode = (currencyCode || "IDR").toUpperCase();
  const parsedRate = Number(exchangeRate) || 1;
  const basePreview =
    typeof foreignTotal === "number" && Number.isFinite(foreignTotal)
      ? foreignTotal * parsedRate
      : null;

  async function fetchRate(code: string) {
    if (code === "IDR") {
      setRateError(null);
      setSourceLabel("BASE");
      onChange({ currencyCode: "IDR", exchangeRate: "1" });
      return;
    }

    setFetching(true);
    setRateError(null);
    try {
      const res = await resolveTransactionCurrencyRate({
        currency_code: code,
        transaction_date: transactionDate,
      });
      if (res.ok && res.data?.data) {
        setSourceLabel(res.data.data.source);
        onChange({
          currencyCode: res.data.data.currency_code,
          exchangeRate: String(res.data.data.exchange_rate),
        });
      } else {
        setSourceLabel("MANUAL");
        setRateError(
          "No stored/JISDOR rate found for this date; enter an override rate.",
        );
      }
    } finally {
      setFetching(false);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end">
        <ErpFormField label="Transaction Currency" htmlFor={`${idPrefix}-curr`}>
          <ErpSelect
            id={`${idPrefix}-curr`}
            value={normalizedCode}
            onChange={(e) => {
              const nextCode = e.target.value.toUpperCase();
              onChange({
                currencyCode: nextCode,
                exchangeRate: nextCode === "IDR" ? "1" : exchangeRate,
              });
              void fetchRate(nextCode);
            }}
          >
            {SUPPORTED_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField
          label={`Kurs ke IDR${sourceLabel ? ` (${sourceLabel})` : ""}`}
          htmlFor={`${idPrefix}-rate`}
        >
          <div className="flex items-center gap-1.5">
            <ErpInput
              id={`${idPrefix}-rate`}
              type="number"
              step="0.0001"
              min="0.0001"
              disabled={normalizedCode === "IDR"}
              value={normalizedCode === "IDR" ? "1" : exchangeRate}
              onChange={(e) => {
                setSourceLabel("OVERRIDE");
                onChange({
                  currencyCode: normalizedCode,
                  exchangeRate: e.target.value,
                });
              }}
            />
            {normalizedCode !== "IDR" ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={fetching}
                onClick={() => void fetchRate(normalizedCode)}
                title="Auto-fetch rate (BI JISDOR / Exchange Rates)"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`}
                />
              </ErpButton>
            ) : null}
          </div>
        </ErpFormField>

        <div className="text-xs text-muted-foreground pb-1.5">
          {basePreview !== null ? (
            <div>
              <span className="block text-[11px] uppercase">
                Functional Equivalent (IDR)
              </span>
              <span className="font-semibold text-foreground tabular-nums">
                {formatIdr(basePreview)}
              </span>
            </div>
          ) : (
            <span>Base functional currency: IDR</span>
          )}
        </div>
      </div>
      {rateError ? (
        <p className="text-xs text-amber-600">{rateError}</p>
      ) : null}
    </div>
  );
}
