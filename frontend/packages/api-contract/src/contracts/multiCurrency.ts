export type ExchangeRateSource = "MANUAL" | "BI_JISDOR" | "API";
export type FxDirection = "AR" | "AP";
export type FxTransactionStatus = "OPEN" | "SETTLED" | "CANCELLED";

export interface MultiCurrencyOverviewDto {
  active_currencies_count: number;
  exchange_rates_count: number;
  open_fx_positions_count: number;
  realized_fx_net_idr: number;
  revaluation_runs_count: number;
  base_currency: string;
}

export interface TenantCurrencyRecord {
  id: string;
  currency_code: string;
  name: string;
  symbol: string;
  decimal_places: number;
  is_base: boolean;
  is_active: boolean;
  latest_rate_to_idr: number | null;
}

export interface ExchangeRateRecord {
  id: string;
  from_currency: string;
  to_currency: string;
  rate: number;
  effective_date: string;
  source: ExchangeRateSource;
  notes: string | null;
}

export interface ResolvedTransactionCurrencyRateDto {
  ok: true;
  currency_code: string;
  exchange_rate: number;
  source: "BASE" | "OVERRIDE" | "EXCHANGE_RATES_TABLE" | "BI_JISDOR" | string;
}

export interface SyncBiJisdorResultDto {
  synced_count: number;
  provider: "BI_JISDOR";
  currency_code: string;
  effective_date: string;
  rate: number;
  record: ExchangeRateRecord;
}

export interface FxTransactionRecord {
  id: string;
  branch_id: string;
  branch_name: string | null;
  direction: FxDirection;
  reference_type: string;
  reference_code: string;
  counterparty_name: string | null;
  currency_code: string;
  foreign_amount: number;
  booking_rate: number;
  booking_base_amount: number;
  booking_date: string;
  settlement_rate: number | null;
  settlement_base_amount: number | null;
  settled_at: string | null;
  realized_gain_loss_idr: number | null;
  settlement_journal_entry_id: string | null;
  status: FxTransactionStatus;
  notes: string | null;
}

export interface FxRevaluationRunRecord {
  id: string;
  branch_id: string;
  branch_name: string | null;
  as_of_date: string;
  currency_code: string;
  closing_rate: number;
  open_positions_count: number;
  open_foreign_net: number;
  unrealized_gain_loss_idr: number;
  journal_entry_id: string | null;
  notes: string | null;
}

export interface InterbranchConsolidationBranchRow {
  branch_id: string;
  branch_name: string;
  revenue: number;
  cogs: number;
  expenses: number;
  net_profit: number;
  total_assets: number;
  total_liabilities: number;
}

export interface EliminatedInterbranchAccountRow {
  coa_code: string;
  coa_name: string;
  debit: number;
  credit: number;
}

export interface InterbranchConsolidationReportDto {
  base_currency: string;
  presentation_currency: string;
  idr_per_presentation_unit: number;
  date_from: string | null;
  date_to: string | null;
  branch_count: number;
  elimination_applied: boolean;
  eliminated_interbranch_accounts: EliminatedInterbranchAccountRow[];
  consolidated_summary: {
    total_revenue: number;
    total_cogs: number;
    gross_profit: number;
    total_expenses: number;
    net_profit: number;
    total_assets: number;
    total_liabilities: number;
    trial_balance_is_balanced: boolean;
  };
  branches: InterbranchConsolidationBranchRow[];
}
