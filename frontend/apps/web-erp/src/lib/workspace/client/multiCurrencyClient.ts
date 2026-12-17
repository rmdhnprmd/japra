import type {
  ExchangeRateRecord,
  ExchangeRateSource,
  FxDirection,
  FxRevaluationRunRecord,
  FxTransactionRecord,
  InterbranchConsolidationReportDto,
  MultiCurrencyOverviewDto,
  ResolvedTransactionCurrencyRateDto,
  SyncBiJisdorResultDto,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  createIdempotencyKey,
  downloadCsvBlobFile,
  downloadPdfBlobFile,
  extractApiErrorMessage,
  fetchPdfBlob,
  type PdfBlobResult,
} from "./helpers";

function unwrap<T>(res: ApiResponse<T>): T {
  if (!res.ok) {
    const fallback = `Multi-Currency API request failed (${res.status})`;
    throw new Error(extractApiErrorMessage(res.data, fallback, res.status));
  }
  return res.data;
}

function idempotencyHeaders(): Record<string, string> {
  return { "Idempotency-Key": createIdempotencyKey() };
}

export async function fetchMultiCurrencyOverview(): Promise<MultiCurrencyOverviewDto> {
  return unwrap(await apiRequest<MultiCurrencyOverviewDto>("/api/finance/multi-currency/overview"));
}

export async function fetchTenantCurrencies(): Promise<TenantCurrencyRecord[]> {
  const res = unwrap(await apiRequest<{ data: TenantCurrencyRecord[] }>("/api/finance/multi-currency/currencies"));
  return res.data;
}

export async function upsertTenantCurrency(payload: {
  currency_code: string;
  name: string;
  symbol?: string;
  decimal_places?: number;
  is_active?: boolean;
}): Promise<TenantCurrencyRecord> {
  return unwrap(
    await apiRequest<TenantCurrencyRecord>("/api/finance/multi-currency/currencies", {
      method: "POST",
      headers: idempotencyHeaders(),
      body: JSON.stringify(payload),
    }),
  );
}

export async function fetchExchangeRates(fromCurrency?: string): Promise<ExchangeRateRecord[]> {
  const qs = fromCurrency ? `?from_currency=${encodeURIComponent(fromCurrency)}` : "";
  const res = unwrap(await apiRequest<{ data: ExchangeRateRecord[] }>(`/api/finance/multi-currency/exchange-rates${qs}`));
  return res.data;
}

export async function upsertExchangeRate(payload: {
  from_currency: string;
  to_currency?: string;
  rate: number;
  effective_date: string;
  source?: ExchangeRateSource;
  notes?: string;
}): Promise<ExchangeRateRecord> {
  return unwrap(
    await apiRequest<ExchangeRateRecord>("/api/finance/multi-currency/exchange-rates", {
      method: "POST",
      headers: idempotencyHeaders(),
      body: JSON.stringify(payload),
    }),
  );
}

export async function updateTenantCurrency(
  currencyId: string,
  payload: {
    name: string;
    symbol?: string;
    decimal_places?: number;
  },
): Promise<TenantCurrencyRecord> {
  return unwrap(
    await apiRequest<TenantCurrencyRecord>(
      `/api/finance/multi-currency/currencies/${currencyId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    ),
  );
}

export async function updateTenantCurrencyStatus(
  currencyId: string,
  is_active: boolean,
): Promise<TenantCurrencyRecord> {
  return unwrap(
    await apiRequest<TenantCurrencyRecord>(
      `/api/finance/multi-currency/currencies/${currencyId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      },
    ),
  );
}

export async function updateExchangeRate(
  rateId: string,
  payload: {
    rate: number;
    effective_date: string;
    source: ExchangeRateSource;
    notes?: string | null;
  },
): Promise<ExchangeRateRecord> {
  return unwrap(
    await apiRequest<ExchangeRateRecord>(
      `/api/finance/multi-currency/exchange-rates/${rateId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    ),
  );
}

export async function deleteExchangeRate(
  rateId: string,
): Promise<{ deleted_id: string }> {
  return unwrap(
    await apiRequest<{ deleted_id: string }>(
      `/api/finance/multi-currency/exchange-rates/${rateId}`,
      { method: "DELETE" },
    ),
  );
}

export async function syncBiJisdorRates(payload?: {
  effective_date?: string;
}): Promise<SyncBiJisdorResultDto> {
  return unwrap(
    await apiRequest<SyncBiJisdorResultDto>(
      "/api/finance/multi-currency/exchange-rates/sync-jisdor",
      {
        method: "POST",
        headers: idempotencyHeaders(),
        body: JSON.stringify(payload ?? {}),
      },
    ),
  );
}

export async function fetchFxTransactions(branchId?: string): Promise<FxTransactionRecord[]> {
  const qs = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : "";
  const res = unwrap(await apiRequest<{ data: FxTransactionRecord[] }>(`/api/finance/multi-currency/fx-transactions${qs}`));
  return res.data;
}

export async function createFxTransaction(payload: {
  branch_id: string;
  direction: FxDirection;
  reference_type?: string;
  reference_code: string;
  counterparty_name?: string;
  currency_code: string;
  foreign_amount: number;
  booking_rate?: number;
  booking_date?: string;
  notes?: string;
}): Promise<{ id: string }> {
  return unwrap(
    await apiRequest<{ id: string }>("/api/finance/multi-currency/fx-transactions", {
      method: "POST",
      headers: idempotencyHeaders(),
      body: JSON.stringify(payload),
    }),
  );
}

export async function settleFxTransaction(
  transactionId: string,
  payload: { settlement_rate?: number; settlement_date?: string },
): Promise<{ id: string; realized_gain_loss_idr: number; journal_number?: string }> {
  return unwrap(
    await apiRequest<{ id: string; realized_gain_loss_idr: number; journal_number?: string }>(
      `/api/finance/multi-currency/fx-transactions/${transactionId}/settle`,
      {
        method: "POST",
        headers: idempotencyHeaders(),
        body: JSON.stringify(payload),
      },
    ),
  );
}

export async function fetchFxRevaluations(branchId?: string): Promise<FxRevaluationRunRecord[]> {
  const qs = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : "";
  const res = unwrap(await apiRequest<{ data: FxRevaluationRunRecord[] }>(`/api/finance/multi-currency/revaluations${qs}`));
  return res.data;
}

export async function runFxRevaluation(payload: {
  branch_id: string;
  currency_code: string;
  as_of_date?: string;
  closing_rate?: number;
  notes?: string;
}): Promise<{ id: string; unrealized_gain_loss_idr: number; journal_number?: string }> {
  return unwrap(
    await apiRequest<{ id: string; unrealized_gain_loss_idr: number; journal_number?: string }>(
      "/api/finance/multi-currency/revaluations/run",
      {
        method: "POST",
        headers: idempotencyHeaders(),
        body: JSON.stringify(payload),
      },
    ),
  );
}

export async function fetchInterbranchConsolidation(params?: {
  currency?: string;
  date_from?: string;
  date_to?: string;
}): Promise<InterbranchConsolidationReportDto> {
  const qs = new URLSearchParams();
  if (params?.currency) qs.set("currency", params.currency);
  if (params?.date_from) qs.set("date_from", params.date_from);
  if (params?.date_to) qs.set("date_to", params.date_to);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  return unwrap(await apiRequest<InterbranchConsolidationReportDto>(`/api/finance/multi-currency/consolidation${query}`));
}

export async function downloadConsolidationCsv(
  params: {
    currency?: string;
    date_from?: string;
    date_to?: string;
  } = {},
  filename = "interbranch-consolidation.csv",
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadCsvBlobFile(
    `/api/finance/multi-currency/consolidation/csv${qs}`,
    filename,
    "Failed to export Consolidation CSV.",
  );
}

export function fetchConsolidationPdfBlob(
  params: {
    currency?: string;
    date_from?: string;
    date_to?: string;
  } = {},
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const qs = buildQueryString(params);
  return fetchPdfBlob(
    `/api/finance/multi-currency/consolidation/pdf${qs}`,
    "Failed to load Consolidation PDF.",
    signal,
  );
}

export async function downloadConsolidationPdf(
  params: {
    currency?: string;
    date_from?: string;
    date_to?: string;
  } = {},
  filename: string,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadPdfBlobFile(
    `/api/finance/multi-currency/consolidation/pdf${qs}`,
    filename,
    "Failed to download Consolidation PDF.",
  );
}

export function resolveTransactionCurrencyRate(params: {
  currency_code: string;
  transaction_date?: string;
  override_rate?: number;
}): Promise<ApiResponse<{ data: ResolvedTransactionCurrencyRateDto }>> {
  const qs = buildQueryString(params);
  return apiRequest<{ data: ResolvedTransactionCurrencyRateDto }>(
    `/api/finance/multi-currency/resolve-rate${qs}`,
    { method: "GET" },
  );
}
