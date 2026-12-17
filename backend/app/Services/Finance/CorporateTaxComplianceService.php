<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Models\Branch;
use App\Models\FiscalReconciliationItem;
use App\Models\TaxMapping;
use App\Models\WithholdingTaxCertificate;
use App\Services\Accounting\FinancialReportService;
use Symfony\Component\Uid\Uuid;

/**
 * Computes SPT Tahunan PPh Badan Fiscal Reconciliation (Laba Komersial -> Penghasilan Kena Pajak),
 * monthly PPh Pasal 25 installment estimates, and seeds standard Indonesian tax mappings.
 */
final class CorporateTaxComplianceService
{
    public const CORPORATE_TAX_RATE = 0.22;

    public function __construct(
        private readonly FinancialReportService $reports,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function fiscalReconciliation(string $tenantId, ?Branch $branch, int $fiscalYear): array
    {
        $pnl = $this->reports->profitAndLoss(
            tenantId: $tenantId,
            branch: $branch,
            dateFrom: sprintf('%04d-01-01', $fiscalYear),
            dateTo: sprintf('%04d-12-31', $fiscalYear),
        );

        $commercialNetProfit = round((float) ($pnl['summary']['net_profit'] ?? 0.0), 2);

        $items = FiscalReconciliationItem::query()
            ->with(['account:id,code,name,account_type', 'branch:id,code,name'])
            ->where('tenant_id', $tenantId)
            ->where('fiscal_year', $fiscalYear)
            ->when($branch instanceof Branch, static function ($q) use ($branch): void {
                $q->where(static function ($sub) use ($branch): void {
                    $sub->whereNull('branch_id')->orWhere('branch_id', $branch->id);
                });
            })
            ->orderBy('created_at')
            ->get();

        $positiveTotal = 0.0;
        $negativeTotal = 0.0;
        $formattedItems = [];

        foreach ($items as $item) {
            $amt = round((float) $item->amount, 2);
            $isPositive = str_starts_with($item->adjustment_type, 'POSITIVE_');
            if ($isPositive) {
                $positiveTotal += $amt;
            } else {
                $negativeTotal += $amt;
            }

            $formattedItems[] = [
                'id' => $item->id,
                'branch_id' => $item->branch_id,
                'branch_name' => $item->branch?->name ?? 'All Branches',
                'fiscal_year' => (int) $item->fiscal_year,
                'coa_id' => $item->coa_id,
                'coa_code' => $item->account?->code,
                'coa_name' => $item->account?->name,
                'adjustment_type' => $item->adjustment_type,
                'direction' => $isPositive ? 'POSITIVE' : 'NEGATIVE',
                'amount' => $amt,
                'tax_basis_reference' => $item->tax_basis_reference,
                'notes' => $item->notes,
            ];
        }

        $positiveTotal = round($positiveTotal, 2);
        $negativeTotal = round($negativeTotal, 2);
        $fiscalTaxableIncome = round($commercialNetProfit + $positiveTotal - $negativeTotal, 2);

        // UU PPh: PKP rounded down to nearest Rp 1.000 before applying 22% corporate rate
        $roundedPkp = $fiscalTaxableIncome > 0
            ? floor($fiscalTaxableIncome / 1000.0) * 1000.0
            : 0.0;
        $estimatedPphBadan = round($roundedPkp * self::CORPORATE_TAX_RATE, 2);

        $prepaidCredits = round((float) WithholdingTaxCertificate::query()
            ->where('tenant_id', $tenantId)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->where('direction', 'PREPAID')
            ->where('status', '!=', 'VOID')
            ->where('period_ym', 'like', sprintf('%04d-%%', $fiscalYear))
            ->sum('tax_amount'), 2);

        $netAnnualPayable = round(max(0.0, $estimatedPphBadan - $prepaidCredits), 2);

        return [
            'fiscal_year' => $fiscalYear,
            'branch_id' => $branch?->id,
            'branch_name' => $branch?->name ?? 'All Branches (Consolidated)',
            'summary' => [
                'total_revenue' => round((float) ($pnl['summary']['total_revenue'] ?? 0.0), 2),
                'total_cogs' => round((float) ($pnl['summary']['total_cogs'] ?? 0.0), 2),
                'total_expenses' => round((float) ($pnl['summary']['total_expenses'] ?? 0.0), 2),
                'commercial_net_profit' => $commercialNetProfit,
                'total_positive_adjustments' => $positiveTotal,
                'total_negative_adjustments' => $negativeTotal,
                'fiscal_taxable_income' => $fiscalTaxableIncome,
                'rounded_pkp' => $roundedPkp,
                'corporate_tax_rate' => self::CORPORATE_TAX_RATE,
                'estimated_pph_badan' => $estimatedPphBadan,
                'prepaid_tax_credits' => $prepaidCredits,
                'net_pph_badan_payable' => $netAnnualPayable,
            ],
            'items' => $formattedItems,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function estimatePph25(string $tenantId, ?Branch $branch, int $fiscalYear): array
    {
        $recon = $this->fiscalReconciliation($tenantId, $branch, $fiscalYear);
        $summary = $recon['summary'];
        $netAnnualTax = (float) $summary['net_pph_badan_payable'];
        $monthlyInstallment = round($netAnnualTax / 12.0, 2);

        return [
            'fiscal_year' => $fiscalYear,
            'target_installment_year' => $fiscalYear + 1,
            'branch_id' => $branch?->id,
            'branch_name' => $recon['branch_name'],
            'commercial_net_profit' => $summary['commercial_net_profit'],
            'fiscal_taxable_income' => $summary['fiscal_taxable_income'],
            'estimated_pph_badan' => $summary['estimated_pph_badan'],
            'prepaid_tax_credits' => $summary['prepaid_tax_credits'],
            'pph25_annual_base' => $netAnnualTax,
            'monthly_pph25_installment' => $monthlyInstallment,
        ];
    }

    /**
     * @return list<TaxMapping>
     */
    public function seedDefaultMappings(string $tenantId): array
    {
        $defaults = [
            ['code' => 'PPN-11', 'name' => 'PPN Standar (11%)', 'tax_category' => 'PPN', 'tax_object_code' => '010', 'rate_npwp' => 11.0, 'rate_non_npwp' => 11.0],
            ['code' => 'PPH23-JASA', 'name' => 'PPh 23 Jasa Manajemen / Konsultan / Teknik', 'tax_category' => 'PPH_23', 'tax_object_code' => '24-104-01', 'rate_npwp' => 2.0, 'rate_non_npwp' => 4.0],
            ['code' => 'PPH23-SEWA', 'name' => 'PPh 23 Sewa Harta / Peralatan', 'tax_category' => 'PPH_23', 'tax_object_code' => '24-100-02', 'rate_npwp' => 2.0, 'rate_non_npwp' => 4.0],
            ['code' => 'PPH42-SEWA', 'name' => 'PPh 4(2) Final Sewa Tanah & Bangunan', 'tax_category' => 'PPH_4_2', 'tax_object_code' => '28-403-02', 'rate_npwp' => 10.0, 'rate_non_npwp' => 10.0],
            ['code' => 'PPH42-KONST', 'name' => 'PPh 4(2) Jasa Konstruksi', 'tax_category' => 'PPH_4_2', 'tax_object_code' => '28-409-10', 'rate_npwp' => 2.65, 'rate_non_npwp' => 2.65],
            ['code' => 'PPH22-IMPOR', 'name' => 'PPh 22 Impor / Pembelian Barang (API)', 'tax_category' => 'PPH_22', 'tax_object_code' => '22-100-01', 'rate_npwp' => 2.5, 'rate_non_npwp' => 7.5],
        ];

        $created = [];
        foreach ($defaults as $row) {
            $existing = TaxMapping::query()
                ->where('tenant_id', $tenantId)
                ->where('code', $row['code'])
                ->first();

            if ($existing instanceof TaxMapping) {
                $created[] = $existing;

                continue;
            }

            $created[] = TaxMapping::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'code' => $row['code'],
                'name' => $row['name'],
                'tax_category' => $row['tax_category'],
                'tax_object_code' => $row['tax_object_code'],
                'rate_npwp' => number_format($row['rate_npwp'], 4, '.', ''),
                'rate_non_npwp' => number_format($row['rate_non_npwp'], 4, '.', ''),
                'is_active' => true,
            ]);
        }

        return $created;
    }
}
