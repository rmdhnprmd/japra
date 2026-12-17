<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;
use Illuminate\Support\Facades\DB;

/**
 * Generates Branch and Read-Only Consolidated Financial Reports (Trial Balance, P&L, Balance Sheet) on pgsql_read.
 * Automatically eliminates inter-branch clearing accounts (`is_interbranch_clearing = true`, e.g. 1190/2190) in Consolidated view (PRD 05 §6.6).
 */
final class FinancialReportService
{
    /**
     * @return array<string, mixed>
     */
    public function trialBalance(string $tenantId, ?Branch $branch, ?string $dateFrom = null, ?string $dateTo = null): array
    {
        $isConsolidated = $branch === null;
        $rows = $this->aggregateAccountBalances($tenantId, $branch?->id, $dateFrom, $dateTo);

        $eliminated = [];
        $filtered = [];
        $debitTotal = 0.0;
        $creditTotal = 0.0;

        foreach ($rows as $row) {
            if ($isConsolidated && $row['is_interbranch_clearing']) {
                $eliminated[] = $row;

                continue;
            }
            $filtered[] = $row;
            $debitTotal += $row['debit'];
            $creditTotal += $row['credit'];
        }

        if ($isConsolidated && $eliminated !== []) {
            $residual = $this->buildInterbranchInTransitRow($eliminated);
            if ($residual !== null) {
                $filtered[] = $residual;
                $debitTotal += $residual['debit'];
                $creditTotal += $residual['credit'];
            }
        }

        return [
            'view_scope' => $isConsolidated ? 'CONSOLIDATED' : 'BRANCH',
            'branch_id' => $branch?->id,
            'branch_name' => $branch?->name ?? 'All Branches (Consolidated)',
            'elimination_applied' => $isConsolidated,
            'eliminated_interbranch_accounts' => $eliminated,
            'rows' => $filtered,
            'totals' => [
                'debit' => round($debitTotal, 4),
                'credit' => round($creditTotal, 4),
                'is_balanced' => abs($debitTotal - $creditTotal) < 0.01,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function profitAndLoss(
        string $tenantId,
        ?Branch $branch,
        ?string $dateFrom = null,
        ?string $dateTo = null,
        ?string $costCenterId = null,
        ?string $departmentId = null,
        ?string $projectId = null,
    ): array {
        $isConsolidated = $branch === null;
        $rows = $this->aggregateAccountBalances(
            tenantId: $tenantId,
            branchId: $branch?->id,
            dateFrom: $dateFrom,
            dateTo: $dateTo,
            excludeYearEndClosing: true,
            costCenterId: $costCenterId,
            departmentId: $departmentId,
            projectId: $projectId,
        );

        $revenueItems = [];
        $cogsItems = [];
        $expenseItems = [];
        $revenueTotal = 0.0;
        $cogsTotal = 0.0;
        $expenseTotal = 0.0;

        foreach ($rows as $row) {
            if ($isConsolidated && $row['is_interbranch_clearing']) {
                continue;
            }

            if ($row['account_type'] === 'REVENUE') {
                $amount = round($row['credit'] - $row['debit'], 4);
                $revenueItems[] = [...$row, 'amount' => $amount];
                $revenueTotal += $amount;
            } elseif ($row['account_type'] === 'COGS') {
                $amount = round($row['debit'] - $row['credit'], 4);
                $cogsItems[] = [...$row, 'amount' => $amount];
                $cogsTotal += $amount;
            } elseif ($row['account_type'] === 'EXPENSE') {
                $amount = round($row['debit'] - $row['credit'], 4);
                $expenseItems[] = [...$row, 'amount' => $amount];
                $expenseTotal += $amount;
            }
        }

        $grossProfit = round($revenueTotal - $cogsTotal, 4);
        $netProfit = round($grossProfit - $expenseTotal, 4);

        return [
            'view_scope' => $isConsolidated ? 'CONSOLIDATED' : 'BRANCH',
            'branch_id' => $branch?->id,
            'branch_name' => $branch?->name ?? 'All Branches (Consolidated)',
            'elimination_applied' => $isConsolidated,
            'filters' => [
                'cost_center_id' => $costCenterId !== '' ? $costCenterId : null,
                'department_id' => $departmentId !== '' ? $departmentId : null,
                'project_id' => $projectId !== '' ? $projectId : null,
            ],
            'sections' => [
                'revenue' => $revenueItems,
                'cogs' => $cogsItems,
                'expenses' => $expenseItems,
            ],
            'summary' => [
                'total_revenue' => round($revenueTotal, 4),
                'total_cogs' => round($cogsTotal, 4),
                'gross_profit' => $grossProfit,
                'total_expenses' => round($expenseTotal, 4),
                'net_profit' => $netProfit,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function balanceSheet(string $tenantId, ?Branch $branch, ?string $asOfDate = null): array
    {
        $isConsolidated = $branch === null;
        $rows = $this->aggregateAccountBalances($tenantId, $branch?->id, null, $asOfDate);

        $assets = [];
        $liabilities = [];
        $equity = [];
        $eliminated = [];
        $assetTotal = 0.0;
        $liabilityTotal = 0.0;
        $equityTotal = 0.0;
        $revenueTotal = 0.0;
        $cogsTotal = 0.0;
        $expenseTotal = 0.0;

        foreach ($rows as $row) {
            if ($isConsolidated && $row['is_interbranch_clearing']) {
                $eliminated[] = $row;

                continue;
            }

            if ($row['account_type'] === 'ASSET') {
                $bal = round($row['debit'] - $row['credit'], 4);
                $assets[] = [...$row, 'balance' => $bal];
                $assetTotal += $bal;
            } elseif ($row['account_type'] === 'LIABILITY') {
                $bal = round($row['credit'] - $row['debit'], 4);
                $liabilities[] = [...$row, 'balance' => $bal];
                $liabilityTotal += $bal;
            } elseif ($row['account_type'] === 'EQUITY') {
                $bal = round($row['credit'] - $row['debit'], 4);
                $equity[] = [...$row, 'balance' => $bal];
                $equityTotal += $bal;
            } elseif ($row['account_type'] === 'REVENUE') {
                $revenueTotal += round($row['credit'] - $row['debit'], 4);
            } elseif ($row['account_type'] === 'COGS') {
                $cogsTotal += round($row['debit'] - $row['credit'], 4);
            } elseif ($row['account_type'] === 'EXPENSE') {
                $expenseTotal += round($row['debit'] - $row['credit'], 4);
            }
        }

        if ($isConsolidated && $eliminated !== []) {
            $residual = $this->buildInterbranchInTransitRow($eliminated);
            if ($residual !== null) {
                if ($residual['account_type'] === 'ASSET') {
                    $bal = round($residual['debit'] - $residual['credit'], 4);
                    $assets[] = [...$residual, 'balance' => $bal];
                    $assetTotal += $bal;
                } else {
                    $bal = round($residual['credit'] - $residual['debit'], 4);
                    $liabilities[] = [...$residual, 'balance' => $bal];
                    $liabilityTotal += $bal;
                }
            }
        }

        $grossProfit = round($revenueTotal - $cogsTotal, 4);
        $currentNetProfit = round($grossProfit - $expenseTotal, 4);
        $totalLiabAndEquity = round($liabilityTotal + $equityTotal + $currentNetProfit, 4);

        return [
            'view_scope' => $isConsolidated ? 'CONSOLIDATED' : 'BRANCH',
            'branch_id' => $branch?->id,
            'branch_name' => $branch?->name ?? 'All Branches (Consolidated)',
            'elimination_applied' => $isConsolidated,
            'eliminated_interbranch_accounts' => $eliminated,
            'sections' => [
                'assets' => $assets,
                'liabilities' => $liabilities,
                'equity' => $equity,
            ],
            'summary' => [
                'total_assets' => round($assetTotal, 4),
                'total_liabilities' => round($liabilityTotal, 4),
                'total_equity' => round($equityTotal, 4),
                'current_period_net_profit' => $currentNetProfit,
                'total_liabilities_and_equity' => $totalLiabAndEquity,
                'is_balanced' => abs($assetTotal - $totalLiabAndEquity) < 0.01,
            ],
        ];
    }

    /**
     * Eliminates only the matched reciprocal offset `min(total_debit, total_credit)` across interbranch clearing
     * accounts and retains any uneliminated net in-transit delta so consolidated TB & BS always remain balanced.
     *
     * @param  list<array{coa_id: string, code: string, name: string, account_type: string, is_interbranch_clearing: bool, debit: float, credit: float, net_balance: float}>  $eliminated
     * @return array{coa_id: string, code: string, name: string, account_type: string, is_interbranch_clearing: bool, debit: float, credit: float, net_balance: float}|null
     */
    private function buildInterbranchInTransitRow(array $eliminated): ?array
    {
        $totalDebit = 0.0;
        $totalCredit = 0.0;

        foreach ($eliminated as $row) {
            $totalDebit += $row['debit'];
            $totalCredit += $row['credit'];
        }

        $netDelta = round($totalDebit - $totalCredit, 4);
        if (abs($netDelta) < 0.0001) {
            return null;
        }

        if ($netDelta > 0) {
            return [
                'coa_id' => 'interbranch-in-transit',
                'code' => 'IB-TRANSIT',
                'name' => 'Interbranch In-Transit Clearing (Net Uneliminated)',
                'account_type' => 'ASSET',
                'is_interbranch_clearing' => true,
                'debit' => $netDelta,
                'credit' => 0.0,
                'net_balance' => $netDelta,
            ];
        }

        $absDelta = round(abs($netDelta), 4);

        return [
            'coa_id' => 'interbranch-in-transit',
            'code' => 'IB-TRANSIT',
            'name' => 'Interbranch In-Transit Clearing (Net Uneliminated)',
            'account_type' => 'LIABILITY',
            'is_interbranch_clearing' => true,
            'debit' => 0.0,
            'credit' => $absDelta,
            'net_balance' => -$absDelta,
        ];
    }

    /**
     * @return list<array{coa_id: string, code: string, name: string, account_type: string, is_interbranch_clearing: bool, debit: float, credit: float, net_balance: float}>
     */
    private function aggregateAccountBalances(
        string $tenantId,
        ?string $branchId,
        ?string $dateFrom,
        ?string $dateTo,
        bool $excludeYearEndClosing = false,
        ?string $costCenterId = null,
        ?string $departmentId = null,
        ?string $projectId = null,
    ): array {
        $rows = DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
            ->when($excludeYearEndClosing, static function ($q): void {
                $q->leftJoin('journal_entries as parent_je', 'parent_je.id', '=', 'je.reversal_of_journal_id')
                    ->whereNotIn('je.source_type', ['YEAR_END_CLOSING', 'YEAR_END_CLOSING_REVERSAL'])
                    ->where(static function ($sub): void {
                        $sub->whereNull('parent_je.id')
                            ->orWhere('parent_je.source_type', '<>', 'YEAR_END_CLOSING');
                    });
            })
            ->where('je.tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('je.branch_id', $branchId))
            ->when($dateFrom !== null && $dateFrom !== '', static fn ($q) => $q->where('je.posting_date', '>=', $dateFrom))
            ->when($dateTo !== null && $dateTo !== '', static fn ($q) => $q->where('je.posting_date', '<=', $dateTo))
            ->when($costCenterId !== null && $costCenterId !== '', static fn ($q) => $q->where('jel.cost_center_id', $costCenterId))
            ->when($departmentId !== null && $departmentId !== '', static fn ($q) => $q->where('jel.department_id', $departmentId))
            ->when($projectId !== null && $projectId !== '', static fn ($q) => $q->where('jel.project_id', $projectId))
            ->groupBy('coa.id', 'coa.code', 'coa.name', 'coa.account_type', 'coa.is_interbranch_clearing')
            ->orderBy('coa.code')
            ->selectRaw('
                coa.id as coa_id,
                coa.code,
                coa.name,
                coa.account_type,
                coa.is_interbranch_clearing,
                COALESCE(SUM(jel.debit), 0) as total_debit,
                COALESCE(SUM(jel.credit), 0) as total_credit
            ')
            ->get();

        return $rows->map(static function (object $r): array {
            $debit = round((float) $r->total_debit, 4);
            $credit = round((float) $r->total_credit, 4);

            return [
                'coa_id' => (string) $r->coa_id,
                'code' => (string) $r->code,
                'name' => (string) $r->name,
                'account_type' => (string) $r->account_type,
                'is_interbranch_clearing' => (bool) $r->is_interbranch_clearing,
                'debit' => $debit,
                'credit' => $credit,
                'net_balance' => round($debit - $credit, 4),
            ];
        })->values()->all();
    }
}
