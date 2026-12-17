export type TaxPeriodStatus = "DRAFT" | "CALCULATED" | "SUBMITTED" | "AMENDED";
export type TaxPeriodType = "PPN_1111" | "PPH_UNIFIKASI" | "PPH_25" | "PPH_BADAN";
export type TaxMappingCategory = "PPN" | "PPH_23" | "PPH_4_2" | "PPH_22" | "PPH_21";
export type WithholdingDirection = "PAYABLE" | "PREPAID";
export type WithholdingCategory = "PPH_23" | "PPH_4_2" | "PPH_22";
export type WithholdingStatus = "DRAFT" | "ISSUED" | "REPORTED" | "VOID";
export type FiscalAdjustmentType =
  | "POSITIVE_PERMANENT"
  | "POSITIVE_TEMPORARY"
  | "NEGATIVE_PERMANENT"
  | "NEGATIVE_TEMPORARY";

export interface TaxPeriodDto {
  id: string;
  branch_id: string | null;
  branch_name: string;
  period_ym: string;
  tax_type: TaxPeriodType;
  status: TaxPeriodStatus;
  vat_output_dpp: number;
  vat_output_tax: number;
  vat_input_creditable_dpp: number;
  vat_input_creditable_tax: number;
  vat_input_non_creditable_tax: number;
  prior_period_compensation: number;
  net_vat_payable: number;
  carry_forward_amount: number;
  bpe_number: string | null;
  ntpn_number: string | null;
  submitted_by_name: string | null;
  submitted_at: string | null;
  notes: string | null;
  metadata_json: Record<string, unknown> | null;
}

export interface SptPpnLineItemDto {
  source: "SALES_INVOICE" | "POS_ORDER" | "SUPPLIER_BILL";
  document_id: string;
  document_number: string;
  tax_invoice_no: string | null;
  document_date: string;
  counterparty_name: string;
  counterparty_npwp: string | null;
  is_vat_creditable?: boolean;
  dpp_amount: number;
  ppn_amount: number;
}

export interface SptPpn1111ResultDto {
  period_ym: string;
  branch_id: string | null;
  position: "KURANG_BAYAR" | "LEBIH_BAYAR" | "NIHIL";
  summary: {
    vat_output_dpp: number;
    vat_output_tax: number;
    vat_input_creditable_dpp: number;
    vat_input_creditable_tax: number;
    vat_input_non_creditable_tax: number;
    prior_period_compensation: number;
    amendment_count: number;
    amendment_tax_delta: number;
    net_vat_payable: number;
    carry_forward_amount: number;
  };
  output_items: SptPpnLineItemDto[];
  input_items: SptPpnLineItemDto[];
  tax_period: TaxPeriodDto | null;
}

export interface TaxMappingDto {
  id: string;
  code: string;
  name: string;
  tax_category: TaxMappingCategory;
  tax_object_code: string;
  rate_npwp: number;
  rate_non_npwp: number;
  coa_payable_id: string | null;
  coa_payable_code: string | null;
  coa_prepaid_id: string | null;
  coa_prepaid_code: string | null;
  is_active: boolean;
}

export interface WithholdingTaxCertificateDto {
  id: string;
  branch_id: string;
  branch_name: string | null;
  period_ym: string;
  direction: WithholdingDirection;
  tax_category: WithholdingCategory;
  tax_mapping_id: string | null;
  tax_mapping_name: string | null;
  tax_object_code: string;
  certificate_number: string;
  certificate_date: string | null;
  counterparty_type: "SUPPLIER" | "CUSTOMER" | "OTHER";
  counterparty_id: string | null;
  counterparty_name: string;
  counterparty_npwp: string | null;
  source_type: string;
  source_id: string | null;
  dpp_amount: number;
  tax_rate: number;
  tax_amount: number;
  status: WithholdingStatus;
  notes: string | null;
}

export interface FiscalReconciliationItemDto {
  id: string;
  branch_id: string | null;
  branch_name: string;
  fiscal_year: number;
  coa_id: string;
  coa_code: string | null;
  coa_name: string | null;
  adjustment_type: FiscalAdjustmentType;
  direction: "POSITIVE" | "NEGATIVE";
  amount: number;
  tax_basis_reference: string | null;
  notes: string | null;
}

export interface FiscalReconciliationReportDto {
  fiscal_year: number;
  branch_id: string | null;
  branch_name: string;
  summary: {
    total_revenue: number;
    total_cogs: number;
    total_expenses: number;
    commercial_net_profit: number;
    total_positive_adjustments: number;
    total_negative_adjustments: number;
    fiscal_taxable_income: number;
    rounded_pkp: number;
    corporate_tax_rate: number;
    estimated_pph_badan: number;
    prepaid_tax_credits: number;
    net_pph_badan_payable: number;
  };
  items: FiscalReconciliationItemDto[];
}

export interface Pph25EstimateDto {
  fiscal_year: number;
  target_installment_year: number;
  branch_id: string | null;
  branch_name: string;
  commercial_net_profit: number;
  fiscal_taxable_income: number;
  estimated_pph_badan: number;
  prepaid_tax_credits: number;
  pph25_annual_base: number;
  monthly_pph25_installment: number;
}

export interface TaxComplianceOverviewDto {
  period_ym: string;
  fiscal_year: number;
  ppn_preview: SptPpn1111ResultDto;
  pph25_estimate: Pph25EstimateDto;
  ebupot_count: number;
  ebupot_total_tax: number;
  tax_amendments_count: number;
  tax_mappings_count: number;
}
