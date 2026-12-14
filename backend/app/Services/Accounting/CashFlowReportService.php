<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;
use Illuminate\Support\Facades\DB;

/**
 * Generates Branch and Read-Only Consolidated Direct Cash Flow Statements
 * from posted General Ledger entries touching Cash & Cash Equivalent accounts.
 */
final class CashFlowReportService
{
    public function __construct(
        private readonly CashFlowClassifier $classifier = new CashFlowClassifier,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function generate(
        string $tenantId,
        ?Branch $branch,
        ?string $dateFrom = null,
        ?string $dateTo = null,
    ): array {
        $isConsolidated = $branch === null;
        $branchId = $branch?->id;

        $cashAccounts = $this->resolveCashAccounts($tenantId, $branchId);
        $cashCoaIds = array_values(array_unique(array_map(static fn (array $a): string => $a['coa_id'], $cashAccounts)));
        $cashCoaCodes = array_values(array_unique(array_map(static fn (array $a): string => $a['code'], $cashAccounts)));

        $openingCash = ($dateFrom !== null && $dateFrom !== '')
            ? $this->sumCashBalanceBeforeDate($tenantId, $branchId, $cashCoaIds, $cashCoaCodes, $dateFrom)
            : 0.0;

        $ledgerClosingCash = $this->sumCashBalanceUpToDate($tenantId, $branchId, $cashCoaIds, $cashCoaCodes, $dateTo);

        $buckets = [
            CashFlowClassifier::CATEGORY_OPERATING => [],
            CashFlowClassifier::CATEGORY_INVESTING => [],
            CashFlowClassifier::CATEGORY_FINANCING => [],
        ];

        $entryLinesByJournal = $this->loadCashTouchingJournalLines(
            tenantId: $tenantId,
            branchId: $branchId,
            cashCoaIds: $cashCoaIds,
            dateFrom: $dateFrom,
            dateTo: $dateTo,
        );

        foreach ($entryLinesByJournal as $lines) {
            $allocated = $this->classifier->classifyJournalEntryLines(
                lines: $lines,
                cashBankCoaIds: $cashCoaIds,
                cashBankCoaCodes: $cashCoaCodes,
                eliminateInterbranch: $isConsolidated,
            );

            foreach ($allocated as $item) {
                $cat = $item['category'];
                $coaId = $item['coa_id'];
                if (! isset($buckets[$cat][$coaId])) {
                    $buckets[$cat][$coaId] = [
                        'coa_id' => $coaId,
                        'code' => $item['code'],
                        'name' => $item['name'],
                        'account_type' => $item['account_type'],
                        'is_interbranch_clearing' => false,
                        'debit' => 0.0,
                        'credit' => 0.0,
                        'net_balance' => 0.0,
                        'amount' => 0.0,
                    ];
                }
                $buckets[$cat][$coaId]['amount'] = round($buckets[$cat][$coaId]['amount'] + $item['amount'], 4);
                $buckets[$cat][$coaId]['net_balance'] = $buckets[$cat][$coaId]['amount'];
            }
        }

        $sortSection = static function (array $map): array {
            $items = array_values(array_filter(
                $map,
                static fn (array $row): bool => abs((float) $row['amount']) >= 0.0001,
            ));
            usort($items, static fn (array $a, array $b): int => strcmp($a['code'], $b['code']));

            return $items;
        };

        $operating = $sortSection($buckets[CashFlowClassifier::CATEGORY_OPERATING]);
        $investing = $sortSection($buckets[CashFlowClassifier::CATEGORY_INVESTING]);
        $financing = $sortSection($buckets[CashFlowClassifier::CATEGORY_FINANCING]);

        $sumAmounts = static fn (array $items): float => round(
            array_reduce($items, static fn (float $acc, array $row): float => $acc + (float) $row['amount'], 0.0),
            4,
        );

        $operatingNet = $sumAmounts($operating);
        $investingNet = $sumAmounts($investing);
        $financingNet = $sumAmounts($financing);
        $netCashChange = round($operatingNet + $investingNet + $financingNet, 4);
        $closingCash = round($openingCash + $netCashChange, 4);

        return [
            'view_scope' => $isConsolidated ? 'CONSOLIDATED' : 'BRANCH',
            'branch_id' => $branchId,
            'branch_name' => $branch?->name ?? 'All Branches (Consolidated)',
            'elimination_applied' => $isConsolidated,
            'cash_accounts' => $cashAccounts,
            'sections' => [
                'operating' => $operating,
                'investing' => $investing,
                'financing' => $financing,
            ],
            'summary' => [
                'opening_cash' => round($openingCash, 4),
                'operating_net' => $operatingNet,
                'investing_net' => $investingNet,
                'financing_net' => $financingNet,
                'net_cash_change' => $netCashChange,
                'closing_cash' => $closingCash,
                'ledger_closing_cash' => round($ledgerClosingCash, 4),
                'is_reconciled' => abs($closingCash - $ledgerClosingCash) < 0.01,
            ],
        ];
    }

    /**
     * @return list<array{coa_id: string, code: string, name: string}>
     */
    private function resolveCashAccounts(string $tenantId, ?string $branchId): array
    {
        $linkedCoaIds = DB::table('cash_bank_accounts')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereNotNull('coa_id')
            ->pluck('coa_id')
            ->map(static fn (mixed $id): string => (string) $id)
            ->all();

        $coas = DB::table('chart_of_accounts')
            ->where('tenant_id', $tenantId)
            ->orderBy('code')
            ->get(['id', 'code', 'name']);

        $linkedSet = array_flip($linkedCoaIds);
        $result = [];

        foreach ($coas as $coa) {
            $id = (string) $coa->id;
            $code = (string) $coa->code;
            if (isset($linkedSet[$id]) || $this->classifier->isCashEquivalentCode($code)) {
                $result[] = [
                    'coa_id' => $id,
                    'code' => $code,
                    'name' => (string) $coa->name,
                ];
            }
        }

        return $result;
    }

    /**
     * @param  list<string>  $cashCoaIds
     * @param  list<string>  $cashCoaCodes
     */
    private function sumCashBalanceBeforeDate(
        string $tenantId,
        ?string $branchId,
        array $cashCoaIds,
        array $cashCoaCodes,
        string $beforeDate,
    ): float {
        if ($cashCoaIds === [] && $cashCoaCodes === []) {
            return 0.0;
        }

        $row = DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
            ->where('je.tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('je.branch_id', $branchId))
            ->where('je.posting_date', '<', $beforeDate)
            ->where(static function ($q) use ($cashCoaIds, $cashCoaCodes): void {
                if ($cashCoaIds !== []) {
                    $q->whereIn('coa.id', $cashCoaIds);
                }
                if ($cashCoaCodes !== []) {
                    $q->orWhereIn('coa.code', $cashCoaCodes);
                }
            })
            ->selectRaw('COALESCE(SUM(jel.debit - jel.credit), 0) as net_cash')
            ->first();

        return round((float) ($row->net_cash ?? 0.0), 4);
    }

    /**
     * @param  list<string>  $cashCoaIds
     * @param  list<string>  $cashCoaCodes
     */
    private function sumCashBalanceUpToDate(
        string $tenantId,
        ?string $branchId,
        array $cashCoaIds,
        array $cashCoaCodes,
        ?string $upToDate,
    ): float {
        if ($cashCoaIds === [] && $cashCoaCodes === []) {
            return 0.0;
        }

        $row = DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
            ->where('je.tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('je.branch_id', $branchId))
            ->when($upToDate !== null && $upToDate !== '', static fn ($q) => $q->where('je.posting_date', '<=', $upToDate))
            ->where(static function ($q) use ($cashCoaIds, $cashCoaCodes): void {
                if ($cashCoaIds !== []) {
                    $q->whereIn('coa.id', $cashCoaIds);
                }
                if ($cashCoaCodes !== []) {
                    $q->orWhereIn('coa.code', $cashCoaCodes);
                }
            })
            ->selectRaw('COALESCE(SUM(jel.debit - jel.credit), 0) as net_cash')
            ->first();

        return round((float) ($row->net_cash ?? 0.0), 4);
    }

    /**
     * @param  list<string>  $cashCoaIds
     * @return array<string, list<array{
     *   coa_id: string,
     *   code: string,
     *   name: string,
     *   account_type: string,
     *   is_interbranch_clearing: bool,
     *   debit: float,
     *   credit: float
     * }>>
     */
    private function loadCashTouchingJournalLines(
        string $tenantId,
        ?string $branchId,
        array $cashCoaIds,
        ?string $dateFrom,
        ?string $dateTo,
    ): array {
        if ($cashCoaIds === []) {
            return [];
        }

        $journalIds = DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->where('je.tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('je.branch_id', $branchId))
            ->when($dateFrom !== null && $dateFrom !== '', static fn ($q) => $q->where('je.posting_date', '>=', $dateFrom))
            ->when($dateTo !== null && $dateTo !== '', static fn ($q) => $q->where('je.posting_date', '<=', $dateTo))
            ->whereIn('jel.coa_id', $cashCoaIds)
            ->distinct()
            ->pluck('je.id')
            ->map(static fn (mixed $id): string => (string) $id)
            ->all();

        if ($journalIds === []) {
            return [];
        }

        $rows = DB::table('journal_entry_lines as jel')
            ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
            ->whereIn('jel.journal_entry_id', $journalIds)
            ->orderBy('jel.journal_entry_id')
            ->orderBy('coa.code')
            ->get([
                'jel.journal_entry_id',
                'coa.id as coa_id',
                'coa.code',
                'coa.name',
                'coa.account_type',
                'coa.is_interbranch_clearing',
                'jel.debit',
                'jel.credit',
            ]);

        $grouped = [];
        foreach ($rows as $row) {
            $jeId = (string) $row->journal_entry_id;
            $grouped[$jeId][] = [
                'coa_id' => (string) $row->coa_id,
                'code' => (string) $row->code,
                'name' => (string) $row->name,
                'account_type' => (string) $row->account_type,
                'is_interbranch_clearing' => (bool) $row->is_interbranch_clearing,
                'debit' => (float) $row->debit,
                'credit' => (float) $row->credit,
            ];
        }

        return $grouped;
    }
}
