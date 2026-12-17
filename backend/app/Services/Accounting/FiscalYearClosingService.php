<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\FiscalYearClosing;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Generates Fiscal Year-End Closing list payloads and previews (closing Revenue, COGS,
 * and Expense accounts into Retained Earnings without wiping historical P&L views).
 */
final class FiscalYearClosingService
{
    public function __construct(
        private readonly AccountingPeriodGuard $periodGuard,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function indexPayload(string $tenantId, ?Branch $branch): array
    {
        $closings = FiscalYearClosing::query()
            ->with([
                'branch:id,code,name',
                'retainedEarningsAccount:id,code,name',
                'closingJournalEntry:id,journal_number,posting_date',
                'reversalJournalEntry:id,journal_number,posting_date',
                'closer:id,full_name',
                'reverser:id,full_name',
            ])
            ->where('tenant_id', $tenantId)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('fiscal_year')
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return [
            'data' => $closings->map(static fn (FiscalYearClosing $c): array => self::formatClosing($c))->values()->all(),
        ];
    }

    /**
     * @return array{ok: true, data: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function preview(
        string $tenantId,
        Branch $branch,
        int $fiscalYear,
        ?string $retainedEarningsCoaId = null,
    ): array {
        $resolvedAccount = $this->resolveRetainedEarningsPreviewAccount($tenantId, $branch->id, $retainedEarningsCoaId);
        if (! $resolvedAccount['ok']) {
            return $resolvedAccount;
        }

        $closingDate = sprintf('%04d-12-31', $fiscalYear);
        $yearStart = sprintf('%04d-01-01', $fiscalYear);

        $existingClosed = FiscalYearClosing::query()
            ->with([
                'branch:id,code,name',
                'retainedEarningsAccount:id,code,name',
                'closingJournalEntry:id,journal_number,posting_date',
                'reversalJournalEntry:id,journal_number,posting_date',
                'closer:id,full_name',
                'reverser:id,full_name',
            ])
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branch->id)
            ->where('fiscal_year', $fiscalYear)
            ->where('status', 'CLOSED')
            ->first();

        $rows = DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
            ->leftJoin('journal_entries as parent_je', 'parent_je.id', '=', 'je.reversal_of_journal_id')
            ->where('je.tenant_id', $tenantId)
            ->where('je.branch_id', $branch->id)
            ->whereBetween('je.posting_date', [$yearStart, $closingDate])
            ->whereIn('coa.account_type', ['REVENUE', 'COGS', 'EXPENSE'])
            ->whereNotIn('je.source_type', ['YEAR_END_CLOSING', 'YEAR_END_CLOSING_REVERSAL'])
            ->where(static function ($q): void {
                $q->whereNull('parent_je.id')
                    ->orWhere('parent_je.source_type', '<>', 'YEAR_END_CLOSING');
            })
            ->groupBy('coa.id', 'coa.code', 'coa.name', 'coa.account_type')
            ->orderBy('coa.code')
            ->selectRaw('
                coa.id as coa_id,
                coa.code,
                coa.name,
                coa.account_type,
                COALESCE(SUM(jel.debit), 0) as total_debit,
                COALESCE(SUM(jel.credit), 0) as total_credit
            ')
            ->get();

        $totalRevenue = 0.0;
        $totalCogs = 0.0;
        $totalExpenses = 0.0;
        $lines = [];
        $totalClosingDebit = 0.0;
        $totalClosingCredit = 0.0;

        foreach ($rows as $row) {
            $debit = round((float) $row->total_debit, 4);
            $credit = round((float) $row->total_credit, 4);
            $accountType = (string) $row->account_type;
            $netCredit = round($credit - $debit, 4);

            if ($accountType === 'REVENUE') {
                $totalRevenue += $netCredit;
            } elseif ($accountType === 'COGS') {
                $totalCogs += -$netCredit;
            } elseif ($accountType === 'EXPENSE') {
                $totalExpenses += -$netCredit;
            }

            if (abs($netCredit) < 0.0001) {
                continue;
            }

            $closeDebit = $netCredit > 0 ? $netCredit : 0.0;
            $closeCredit = $netCredit < 0 ? round(abs($netCredit), 4) : 0.0;
            $totalClosingDebit += $closeDebit;
            $totalClosingCredit += $closeCredit;

            $lines[] = [
                'coa_id' => (string) $row->coa_id,
                'coa_code' => (string) $row->code,
                'coa_name' => (string) $row->name,
                'account_type' => $accountType,
                'debit' => $closeDebit,
                'credit' => $closeCredit,
                'memo' => sprintf('Close FY %d %s (%s)', $fiscalYear, $row->code, $row->name),
            ];
        }

        $totalRevenue = round($totalRevenue, 4);
        $totalCogs = round($totalCogs, 4);
        $totalExpenses = round($totalExpenses, 4);
        $netIncome = round($totalRevenue - $totalCogs - $totalExpenses, 4);

        if ($lines !== [] && abs($netIncome) >= 0.0001) {
            $reDebit = $netIncome < 0 ? round(abs($netIncome), 4) : 0.0;
            $reCredit = $netIncome > 0 ? $netIncome : 0.0;
            $totalClosingDebit += $reDebit;
            $totalClosingCredit += $reCredit;

            $lines[] = [
                'coa_id' => $resolvedAccount['account']['id'],
                'coa_code' => $resolvedAccount['account']['code'],
                'coa_name' => $resolvedAccount['account']['name'],
                'account_type' => 'EQUITY',
                'debit' => $reDebit,
                'credit' => $reCredit,
                'memo' => $netIncome >= 0
                    ? sprintf('Transfer FY %d net profit to Retained Earnings', $fiscalYear)
                    : sprintf('Transfer FY %d net loss to Retained Earnings', $fiscalYear),
            ];
        }

        $periodGuard = $this->periodGuard->assertPostingAllowed(
            $tenantId,
            $branch->id,
            Carbon::parse($closingDate),
        );

        $checklist = [
            [
                'key' => 'not_already_closed',
                'passed' => ! ($existingClosed instanceof FiscalYearClosing),
                'label' => 'Fiscal Year Open for Closing',
                'detail' => $existingClosed instanceof FiscalYearClosing
                    ? sprintf('FY %d was already closed by journal %s.', $fiscalYear, $existingClosed->closingJournalEntry?->journal_number ?? '-')
                    : sprintf('FY %d has no active year-end closing for %s.', $fiscalYear, $branch->name),
            ],
            [
                'key' => 'has_closing_entries',
                'passed' => count($lines) >= 2,
                'label' => 'P&L Balances Available',
                'detail' => count($lines) >= 2
                    ? sprintf('%d closing journal lines prepared for FY %d.', count($lines), $fiscalYear)
                    : sprintf('No non-zero Revenue, COGS, or Expense balances found in FY %d.', $fiscalYear),
            ],
            [
                'key' => 'december_period_postable',
                'passed' => $periodGuard['ok'],
                'label' => sprintf('Period %04d-12 Postable', $fiscalYear),
                'detail' => $periodGuard['ok']
                    ? sprintf('December %d accounting period allows posting on %s.', $fiscalYear, $closingDate)
                    : $periodGuard['block']->userMessage,
            ],
        ];

        $canClose = $checklist[0]['passed'] && $checklist[1]['passed'] && $checklist[2]['passed'];

        return [
            'ok' => true,
            'data' => [
                'fiscal_year' => $fiscalYear,
                'closing_date' => $closingDate,
                'branch_id' => $branch->id,
                'branch_name' => $branch->name,
                'retained_earnings_account' => $resolvedAccount['account'],
                'existing_closing' => $existingClosed instanceof FiscalYearClosing
                    ? self::formatClosing($existingClosed)
                    : null,
                'summary' => [
                    'total_revenue' => $totalRevenue,
                    'total_cogs' => $totalCogs,
                    'total_expenses' => $totalExpenses,
                    'net_income' => $netIncome,
                    'line_count' => count($lines),
                    'total_debit' => round($totalClosingDebit, 4),
                    'total_credit' => round($totalClosingCredit, 4),
                ],
                'lines' => $lines,
                'checklist' => $checklist,
                'can_close' => $canClose,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function formatClosing(FiscalYearClosing $closing): array
    {
        return [
            'id' => $closing->id,
            'branch_id' => $closing->branch_id,
            'branch_name' => $closing->branch?->name,
            'branch_code' => $closing->branch?->code,
            'fiscal_year' => (int) $closing->fiscal_year,
            'closing_date' => $closing->closing_date?->toDateString(),
            'status' => $closing->status,
            'retained_earnings_coa_id' => $closing->retained_earnings_coa_id,
            'retained_earnings_code' => $closing->retainedEarningsAccount?->code,
            'retained_earnings_name' => $closing->retainedEarningsAccount?->name,
            'closing_journal_entry_id' => $closing->closing_journal_entry_id,
            'closing_journal_number' => $closing->closingJournalEntry?->journal_number,
            'reversal_journal_entry_id' => $closing->reversal_journal_entry_id,
            'reversal_journal_number' => $closing->reversalJournalEntry?->journal_number,
            'total_revenue' => (float) $closing->total_revenue,
            'total_cogs' => (float) $closing->total_cogs,
            'total_expenses' => (float) $closing->total_expenses,
            'net_income' => (float) $closing->net_income,
            'closed_by_name' => $closing->closer?->full_name,
            'closed_at' => $closing->closed_at?->toIso8601String(),
            'reversed_by_name' => $closing->reverser?->full_name,
            'reversed_at' => $closing->reversed_at?->toIso8601String(),
            'reversal_reason' => $closing->reversal_reason,
            'notes' => $closing->notes,
        ];
    }

    /**
     * @return array{ok: true, account: array{id: ?string, code: string, name: string, account_type: string, will_auto_create: bool}}|array{ok: false, status: int, error: string, message: string}
     */
    private function resolveRetainedEarningsPreviewAccount(
        string $tenantId,
        string $branchId,
        ?string $retainedEarningsCoaId,
    ): array {
        if ($retainedEarningsCoaId !== null && trim($retainedEarningsCoaId) !== '') {
            $coa = ChartOfAccount::query()
                ->where('tenant_id', $tenantId)
                ->where(static function ($q) use ($branchId): void {
                    $q->whereNull('branch_id')->orWhere('branch_id', $branchId);
                })
                ->find(trim($retainedEarningsCoaId));

            if (! $coa instanceof ChartOfAccount) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_RETAINED_EARNINGS_COA',
                    'message' => 'Selected Retained Earnings account was not found in this branch scope.',
                ];
            }

            if ($coa->account_type !== 'EQUITY' || ! $coa->is_active) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_RETAINED_EARNINGS_COA',
                    'message' => 'Retained Earnings target must be an active EQUITY account.',
                ];
            }

            return [
                'ok' => true,
                'account' => [
                    'id' => (string) $coa->id,
                    'code' => (string) $coa->code,
                    'name' => (string) $coa->name,
                    'account_type' => (string) $coa->account_type,
                    'will_auto_create' => false,
                ],
            ];
        }

        $defaultCoa = ChartOfAccount::query()
            ->where('tenant_id', $tenantId)
            ->where('code', SystemCoaCatalog::RETAINED_EARNINGS)
            ->first();

        if ($defaultCoa instanceof ChartOfAccount) {
            return [
                'ok' => true,
                'account' => [
                    'id' => (string) $defaultCoa->id,
                    'code' => (string) $defaultCoa->code,
                    'name' => (string) $defaultCoa->name,
                    'account_type' => (string) $defaultCoa->account_type,
                    'will_auto_create' => false,
                ],
            ];
        }

        $def = SystemCoaCatalog::definitions()[SystemCoaCatalog::RETAINED_EARNINGS];

        return [
            'ok' => true,
            'account' => [
                'id' => null,
                'code' => SystemCoaCatalog::RETAINED_EARNINGS,
                'name' => $def['name'],
                'account_type' => $def['type'],
                'will_auto_create' => true,
            ],
        ];
    }
}
