"use client";

import type {
  InterbranchConsolidationReportDto,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { fetchInterbranchConsolidation } from "@/lib/workspace/client/multiCurrencyClient";
import { ConsolidationReportBody } from "./ConsolidationReportBody";

interface Props {
  currencies: TenantCurrencyRecord[];
  initialReport: InterbranchConsolidationReportDto | null;
  onError: (msg: string) => void;
}

export function ConsolidationTab({ currencies, initialReport, onError }: Props) {
  const [overrideReport, setOverrideReport] = useState<{
    source: InterbranchConsolidationReportDto | null;
    data: InterbranchConsolidationReportDto;
  } | null>(null);
  const [currency, setCurrency] = useState(
    initialReport?.presentation_currency ?? "IDR",
  );
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const { submitting: loading, runAction } = useErpAsyncAction(onError);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    await runAction(
      () =>
        fetchInterbranchConsolidation({
          currency,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        }),
      {
        errorFallback: "Failed to generate consolidation report.",
        onSuccess: (next) => {
          setOverrideReport({ source: initialReport, data: next });
        },
      },
    );
  }

  const activeReport =
    overrideReport && overrideReport.source === initialReport
      ? overrideReport.data
      : initialReport;

  return (
    <div className="space-y-5">
      <ErpFormSectionCard
        icon={SlidersHorizontal}
        title="Translation & Consolidation Parameters"
        description="Translate multi-branch financial statements into a presentation currency and eliminate inter-branch clearing balances."
        className="space-y-4"
      >
        <form
          onSubmit={handleRun}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <ErpFormField
            htmlFor="cons-currency"
            label="Presentation Currency"
            size="compact"
          >
            <ErpSelect
              id="cons-currency"
              name="presentation_currency"
              sizeVariant="compact"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {currencies.map((c) => (
                <option key={c.currency_code} value={c.currency_code}>
                  {c.currency_code} — {c.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="cons-date-from" label="From Date" size="compact">
            <ErpInput
              id="cons-date-from"
              name="date_from"
              type="date"
              sizeVariant="compact"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="cons-date-to" label="To Date" size="compact">
            <ErpInput
              id="cons-date-to"
              name="date_to"
              type="date"
              sizeVariant="compact"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </ErpFormField>

          <div className="flex items-end">
            <ErpButton
              type="submit"
              variant="cta"
              size="sm"
              fullWidth
              disabled={loading}
            >
              {loading ? "Translating..." : "Translate & Consolidate"}
            </ErpButton>
          </div>
        </form>
      </ErpFormSectionCard>

      {activeReport ? <ConsolidationReportBody report={activeReport} /> : null}
    </div>
  );
}
