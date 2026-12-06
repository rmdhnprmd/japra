<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Models\Branch;
use App\Services\Finance\FxAccountingService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Produces Inter-branch Consolidated Financial Summary with automatic inter-branch clearing elimination
 * (1190/2190) and optional presentation currency translation using effective exchange rates.
 */
final class InterbranchConsolidationAction
{
    public function __construct(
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

        $hasDateFrom = $dateFrom !== null && $dateFrom !== '';
        $query = DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
            ->where('je.tenant_id', $tenantId)
            ->when($dateTo !== null && $dateTo !== '', static fn ($q) => $q->where('je.posting_date', '<=', $dateTo))
            ->groupBy('je.branch_id', 'coa.id', 'coa.code', 'coa.name', 'coa.account_type', 'coa.is_interbranch_clearing')
            ->orderBy('coa.code');

        if ($hasDateFrom) {
            $query->selectRaw('
                je.branch_id,
                coa.id as coa_id,
                coa.code,
                coa.name,
                coa.account_type,
                coa.is_interbranch_clearing,
                COALESCE(SUM(jel.debit), 0) as bs_debit,
                COALESCE(SUM(jel.credit), 0) as bs_credit,
                COALESCE(SUM(CASE WHEN je.posting_date >= ? THEN jel.debit ELSE 0 END), 0) as period_debit,
                COALESCE(SUM(CASE WHEN je.posting_date >= ? THEN jel.credit ELSE 0 END), 0) as period_credit,
                SUM(CASE WHEN je.posting_date >= ? THEN 1 ELSE 0 END) as period_line_count
            ', [$dateFrom, $dateFrom, $dateFrom]);
        } else {
            $query->selectRaw('
                je.branch_id,
                coa.id as coa_id,
                coa.code,
                coa.name,
                coa.account_type,
                coa.is_interbranch_clearing,
                COALESCE(SUM(jel.debit), 0) as bs_debit,
                COALESCE(SUM(jel.credit), 0) as bs_credit,
                COALESCE(SUM(jel.debit), 0) as period_debit,
                COALESCE(SUM(jel.credit), 0) as period_credit,
                COUNT(*) as period_line_count
            ');
        }

        $aggregatedRows = $query->get();

        /** @var array<string, list<array{account_type: string, bs_debit: float, bs_credit: float, period_debit: float, period_credit: float, period_line_count: int}>> $branchRows */
        $branchRows = [];
        /** @var array<string, array{code: string, name: string, account_type: string, is_interbranch_clearing: bool, bs_debit: float, bs_credit: float, period_debit: float, period_credit: float, period_line_count: int}> $consolidatedByCoa */
        $consolidatedByCoa = [];

        foreach ($aggregatedRows as $row) {
            $branchId = (string) $row->branch_id;
            $coaId = (string) $row->coa_id;
            $bsDebit = (float) $row->bs_debit;
            $bsCredit = (float) $row->bs_credit;
            $periodDebit = (float) $row->period_debit;
            $periodCredit = (float) $row->period_credit;
            $periodLineCount = (int) $row->period_line_count;

            $branchRows[$branchId][] = [
                'account_type' => (string) $row->account_type,
                'bs_debit' => round($bsDebit, 4),
                'bs_credit' => round($bsCredit, 4),
                'period_debit' => round($periodDebit, 4),
                'period_credit' => round($periodCredit, 4),
                'period_line_count' => $periodLineCount,
            ];

            if (! isset($consolidatedByCoa[$coaId])) {
                $consolidatedByCoa[$coaId] = [
                    'code' => (string) $row->code,
                    'name' => (string) $row->name,
                    'account_type' => (string) $row->account_type,
                    'is_interbranch_clearing' => (bool) $row->is_interbranch_clearing,
                    'bs_debit' => 0.0,
                    'bs_credit' => 0.0,
                    'period_debit' => 0.0,
                    'period_credit' => 0.0,
                    'period_line_count' => 0,
                ];
            }

            $consolidatedByCoa[$coaId]['bs_debit'] += $bsDebit;
            $consolidatedByCoa[$coaId]['bs_credit'] += $bsCredit;
            $consolidatedByCoa[$coaId]['period_debit'] += $periodDebit;
            $consolidatedByCoa[$coaId]['period_credit'] += $periodCredit;
            $consolidatedByCoa[$coaId]['period_line_count'] += $periodLineCount;
        }

        $branchBreakdown = [];
        foreach ($branches as $branch) {
            $revenueTotal = 0.0;
            $cogsTotal = 0.0;
            $expenseTotal = 0.0;
            $assetTotal = 0.0;
            $liabilityTotal = 0.0;

            foreach ($branchRows[$branch->id] ?? [] as $row) {
                if ($row['period_line_count'] > 0) {
                    if ($row['account_type'] === 'REVENUE') {
                        $revenueTotal += round($row['period_credit'] - $row['period_debit'], 4);
                    } elseif ($row['account_type'] === 'COGS') {
                        $cogsTotal += round($row['period_debit'] - $row['period_credit'], 4);
                    } elseif ($row['account_type'] === 'EXPENSE') {
                        $expenseTotal += round($row['period_debit'] - $row['period_credit'], 4);
                    }
                }

                if ($row['account_type'] === 'ASSET') {
                    $assetTotal += round($row['bs_debit'] - $row['bs_credit'], 4);
                } elseif ($row['account_type'] === 'LIABILITY') {
                    $liabilityTotal += round($row['bs_credit'] - $row['bs_debit'], 4);
                }
            }

            $grossProfit = round($revenueTotal - $cogsTotal, 4);
            $netProfit = round($grossProfit - $expenseTotal, 4);

            $branchBreakdown[] = [
                'branch_id' => $branch->id,
                'branch_name' => $branch->name,
                'revenue' => $convert(round($revenueTotal, 4)),
                'cogs' => $convert(round($cogsTotal, 4)),
                'expenses' => $convert(round($expenseTotal, 4)),
                'net_profit' => $convert($netProfit),
                'total_assets' => $convert(round($assetTotal, 4)),
                'total_liabilities' => $convert(round($liabilityTotal, 4)),
            ];
        }

        $consolidatedAccounts = array_values($consolidatedByCoa);
        usort($consolidatedAccounts, static fn (array $a, array $b): int => strcmp($a['code'], $b['code']));

        $consolidatedRevenue = 0.0;
        $consolidatedCogs = 0.0;
        $consolidatedExpenses = 0.0;
        $consolidatedAssets = 0.0;
        $consolidatedLiabilities = 0.0;
        $tbDebitTotal = 0.0;
        $tbCreditTotal = 0.0;
        $tbEliminatedDebit = 0.0;
        $tbEliminatedCredit = 0.0;
        $bsEliminatedDebit = 0.0;
        $bsEliminatedCredit = 0.0;
        $eliminatedAccounts = [];

        foreach ($consolidatedAccounts as $acc) {
            $bsDebit = round($acc['bs_debit'], 4);
            $bsCredit = round($acc['bs_credit'], 4);

            if ($acc['is_interbranch_clearing']) {
                $bsEliminatedDebit += $bsDebit;
                $bsEliminatedCredit += $bsCredit;
            } elseif ($acc['account_type'] === 'ASSET') {
                $consolidatedAssets += round($bsDebit - $bsCredit, 4);
            } elseif ($acc['account_type'] === 'LIABILITY') {
                $consolidatedLiabilities += round($bsCredit - $bsDebit, 4);
            }

            if ($acc['period_line_count'] <= 0) {
                continue;
            }

            $pDebit = round($acc['period_debit'], 4);
            $pCredit = round($acc['period_credit'], 4);

            if ($acc['is_interbranch_clearing']) {
                $tbEliminatedDebit += $pDebit;
                $tbEliminatedCredit += $pCredit;
                $eliminatedAccounts[] = [
                    'coa_code' => $acc['code'],
                    'coa_name' => $acc['name'],
                    'debit' => $convert($pDebit),
                    'credit' => $convert($pCredit),
                ];

                continue;
            }

            $tbDebitTotal += $pDebit;
            $tbCreditTotal += $pCredit;

            if ($acc['account_type'] === 'REVENUE') {
                $consolidatedRevenue += round($pCredit - $pDebit, 4);
            } elseif ($acc['account_type'] === 'COGS') {
                $consolidatedCogs += round($pDebit - $pCredit, 4);
            } elseif ($acc['account_type'] === 'EXPENSE') {
                $consolidatedExpenses += round($pDebit - $pCredit, 4);
            }
        }

        $tbNetDelta = round($tbEliminatedDebit - $tbEliminatedCredit, 4);
        if (abs($tbNetDelta) >= 0.0001) {
            if ($tbNetDelta > 0) {
                $tbDebitTotal += $tbNetDelta;
            } else {
                $tbCreditTotal += round(abs($tbNetDelta), 4);
            }
        }

        $bsNetDelta = round($bsEliminatedDebit - $bsEliminatedCredit, 4);
        if (abs($bsNetDelta) >= 0.0001) {
            if ($bsNetDelta > 0) {
                $consolidatedAssets += $bsNetDelta;
            } else {
                $consolidatedLiabilities += round(abs($bsNetDelta), 4);
            }
        }

        $consolidatedGrossProfit = round($consolidatedRevenue - $consolidatedCogs, 4);
        $consolidatedNetProfit = round($consolidatedGrossProfit - $consolidatedExpenses, 4);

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
                    'total_revenue' => $convert(round($consolidatedRevenue, 4)),
                    'total_cogs' => $convert(round($consolidatedCogs, 4)),
                    'gross_profit' => $convert($consolidatedGrossProfit),
                    'total_expenses' => $convert(round($consolidatedExpenses, 4)),
                    'net_profit' => $convert($consolidatedNetProfit),
                    'total_assets' => $convert(round($consolidatedAssets, 4)),
                    'total_liabilities' => $convert(round($consolidatedLiabilities, 4)),
                    'trial_balance_is_balanced' => abs($tbDebitTotal - $tbCreditTotal) < 0.01,
                ],
                'branches' => $branchBreakdown,
            ],
        ];
    }
}
