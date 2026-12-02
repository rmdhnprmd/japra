<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Models\Branch;
use App\Services\Accounting\FinancialReportService;
use App\Services\Finance\FxAccountingService;
use Symfony\Component\HttpFoundation\Response;

/**
 * Produces Inter-branch Consolidated Financial Summary with automatic inter-branch clearing elimination
 * (1190/2190) and optional presentation currency translation using effective exchange rates.
 */
final class InterbranchConsolidationAction
{
    public function __construct(
        private readonly FinancialReportService $reportService,
        private readonly FxAccountingService $fxService,
    ) {}

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function summary(
        string $tenantId,
        string $presentationCurrency = 'IDR',
        ?string $dateFrom = null,
        ?string $dateTo = null,
    ): array {
        $currency = strtoupper(trim($presentationCurrency ?: 'IDR'));
        $translationRate = 1.0;

        if ($currency !== 'IDR') {
            $idrPerForeign = $this->fxService->resolveLatestRate($tenantId, $currency, 'IDR', $dateTo);
            if ($idrPerForeign === null || $idrPerForeign <= 0) {
                return [
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => [
                        'error' => 'EXCHANGE_RATE_NOT_FOUND',
                        'message' => "No exchange rate found to translate consolidated report into {$currency}.",
                    ],
                ];
            }
            $translationRate = $idrPerForeign;
        }

        $convert = static fn (float $idr): float => $currency === 'IDR'
            ? round($idr, 4)
            : round($idr / $translationRate, 4);

        $branches = Branch::query()
            ->where('tenant_id', $tenantId)
            ->orderBy('name')
            ->get();

        $branchBreakdown = [];
        foreach ($branches as $branch) {
            $pnl = $this->reportService->profitAndLoss($tenantId, $branch, $dateFrom, $dateTo);
            $bs = $this->reportService->balanceSheet($tenantId, $branch, $dateTo);
            $branchBreakdown[] = [
                'branch_id' => $branch->id,
                'branch_name' => $branch->name,
                'revenue' => $convert((float) $pnl['summary']['total_revenue']),
                'cogs' => $convert((float) $pnl['summary']['total_cogs']),
                'expenses' => $convert((float) $pnl['summary']['total_expenses']),
                'net_profit' => $convert((float) $pnl['summary']['net_profit']),
                'total_assets' => $convert((float) $bs['summary']['total_assets']),
                'total_liabilities' => $convert((float) $bs['summary']['total_liabilities']),
            ];
        }

        $consolidatedPnl = $this->reportService->profitAndLoss($tenantId, null, $dateFrom, $dateTo);
        $consolidatedTb = $this->reportService->trialBalance($tenantId, null, $dateFrom, $dateTo);
        $consolidatedBs = $this->reportService->balanceSheet($tenantId, null, $dateTo);

        $eliminatedAccounts = array_map(static fn (array $row): array => [
            'coa_code' => $row['code'],
            'coa_name' => $row['name'],
            'debit' => $convert((float) $row['debit']),
            'credit' => $convert((float) $row['credit']),
        ], $consolidatedTb['eliminated_interbranch_accounts']);

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'base_currency' => 'IDR',
                'presentation_currency' => $currency,
                'idr_per_presentation_unit' => $translationRate,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'branch_count' => count($branchBreakdown),
                'elimination_applied' => true,
                'eliminated_interbranch_accounts' => $eliminatedAccounts,
                'consolidated_summary' => [
                    'total_revenue' => $convert((float) $consolidatedPnl['summary']['total_revenue']),
                    'total_cogs' => $convert((float) $consolidatedPnl['summary']['total_cogs']),
                    'gross_profit' => $convert((float) $consolidatedPnl['summary']['gross_profit']),
                    'total_expenses' => $convert((float) $consolidatedPnl['summary']['total_expenses']),
                    'net_profit' => $convert((float) $consolidatedPnl['summary']['net_profit']),
                    'total_assets' => $convert((float) $consolidatedBs['summary']['total_assets']),
                    'total_liabilities' => $convert((float) $consolidatedBs['summary']['total_liabilities']),
                    'trial_balance_is_balanced' => (bool) $consolidatedTb['totals']['is_balanced'],
                ],
                'branches' => $branchBreakdown,
            ],
        ];
    }
}
