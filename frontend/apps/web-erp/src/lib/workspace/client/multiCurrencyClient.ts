import type {
  ExchangeRateRecord,
  ExchangeRateSource,
  FxDirection,
  FxRevaluationRunRecord,
  FxTransactionRecord,
  InterbranchConsolidationReportDto,
  MultiCurrencyOverviewDto,
  TenantCurrencyRecord,
} from "@japra/api-contract";
import { apiRequest } from "@/lib/apiClient";

function unwrap<T>(res: { ok: boolean; status: number; data: T; error?: string }): T {
  if (!res.ok) {
    throw new Error(res.error || `Multi-Currency API request failed (${res.status})`);
  }
  return res.data;
}

function idempotencyHeaders(): Record<string, string> {
  const key =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
  return { "Idempotency-Key": key };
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
