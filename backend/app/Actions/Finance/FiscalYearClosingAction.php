<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\FiscalYearClosing;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Accounting\FiscalYearClosingService;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Executes and reverses Fiscal Year-End Closing journals transferring annual
 * Revenue, COGS, and Operating Expenses into Retained Earnings (3201).
 */
final class FiscalYearClosingAction
{
    public function __construct(
        private readonly FiscalYearClosingService $closingService,
        private readonly LedgerPostingService $ledger,
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, closing: FiscalYearClosing}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        int $fiscalYear,
        ?string $retainedEarningsCoaId = null,
        ?string $notes = null,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin() && ! $actor->hasRole('ACCOUNTANT')) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ACCOUNTANT_OR_ADMIN_REQUIRED',
                'message' => 'Fiscal year-end closing requires Accountant or Tenant Admin role.',
            ];
        }

        try {
            /** @var array{ok: true, closing: FiscalYearClosing}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $result */
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $fiscalYear, $retainedEarningsCoaId, $notes, $ipAddress): array {
                DB::statement(
                    "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
                    ["fiscal_year_closing:{$tenant->id}:{$branch->id}:{$fiscalYear}"],
                );

                $previewRes = $this->closingService->preview($tenant->id, $branch, $fiscalYear, $retainedEarningsCoaId);
                if (! $previewRes['ok']) {
                    return $previewRes;
                }

                $preview = $previewRes['data'];
                if ($preview['existing_closing'] !== null) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'FISCAL_YEAR_ALREADY_CLOSED',
                        'message' => sprintf('Fiscal year %d has already been closed for %s.', $fiscalYear, $branch->name),
                    ];
                }

                $closingDate = Carbon::parse((string) $preview['closing_date']);
                $periodGuard = $this->periodGuard->assertPostingAllowed($tenant->id, $branch->id, $closingDate);
                if (! $periodGuard['ok']) {
                    return $periodGuard;
                }

                $previewLines = $preview['lines'];
                if (count($previewLines) < 2) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'NO_BALANCES_TO_CLOSE',
                        'message' => sprintf('No non-zero Revenue, COGS, or Expense balances found to close for FY %d.', $fiscalYear),
                    ];
                }

                $targetCoa = $retainedEarningsCoaId !== null && trim($retainedEarningsCoaId) !== ''
                    ? ChartOfAccount::query()->where('tenant_id', $tenant->id)->findOrFail(trim($retainedEarningsCoaId))
                    : $this->coaCatalog->ensureAccount($tenant->id, SystemCoaCatalog::RETAINED_EARNINGS);

                $journalLines = [];
                foreach ($previewLines as $line) {
                    $coaId = $line['coa_id'] !== null ? (string) $line['coa_id'] : $targetCoa->id;
                    $journalLines[] = [
                        'coa_id' => $coaId,
                        'debit' => (float) $line['debit'],
                        'credit' => (float) $line['credit'],
                        'memo' => (string) $line['memo'],
                    ];
                }

                $closingId = Uuid::v7()->toRfc4122();
                $journal = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'YEAR_END_CLOSING',
                    sourceId: $closingId,
                    description: sprintf('Fiscal Year %d Closing Entry (%s)', $fiscalYear, $branch->name),
                    lines: $journalLines,
                    postingDate: $closingDate,
                );

                $summary = $preview['summary'];
                $closing = FiscalYearClosing::create([
                    'id' => $closingId,
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'fiscal_year' => $fiscalYear,
                    'closing_date' => $closingDate->toDateString(),
                    'status' => 'CLOSED',
                    'retained_earnings_coa_id' => $targetCoa->id,
                    'closing_journal_entry_id' => $journal->id,
                    'total_revenue' => number_format((float) $summary['total_revenue'], 4, '.', ''),
                    'total_cogs' => number_format((float) $summary['total_cogs'], 4, '.', ''),
                    'total_expenses' => number_format((float) $summary['total_expenses'], 4, '.', ''),
                    'net_income' => number_format((float) $summary['net_income'], 4, '.', ''),
                    'closed_by' => $actor->id,
                    'closed_at' => now(),
                    'notes' => $notes !== null && trim($notes) !== '' ? trim($notes) : null,
                ]);

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'FISCAL_YEAR_CLOSED',
                    targetType: 'fiscal_year_closing',
                    targetId: $closing->id,
                    auditMetadata: [
                        'fiscal_year' => $fiscalYear,
                        'closing_date' => $closingDate->toDateString(),
                        'retained_earnings_coa_code' => $targetCoa->code,
                        'closing_journal_number' => $journal->journal_number,
                        'net_income' => (float) $summary['net_income'],
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'closing' => $closing->fresh([
                        'branch:id,code,name',
                        'retainedEarningsAccount:id,code,name',
                        'closingJournalEntry:id,journal_number,posting_date',
                        'reversalJournalEntry:id,journal_number,posting_date',
                        'closer:id,full_name',
                        'reverser:id,full_name',
                    ]),
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }

    /**
     * @return array{ok: true, closing: FiscalYearClosing}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function reverse(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        FiscalYearClosing $closing,
        string $reason,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin() && ! $actor->hasRole('ACCOUNTANT')) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ACCOUNTANT_OR_ADMIN_REQUIRED',
                'message' => 'Reversing a fiscal year-end closing requires Accountant or Tenant Admin role.',
            ];
        }

        if ($closing->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'BRANCH_MISMATCH',
                'message' => 'Fiscal year closing belongs to another branch.',
            ];
        }

        try {
            /** @var array{ok: true, closing: FiscalYearClosing}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $result */
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $closing, $reason, $ipAddress): array {
                $locked = FiscalYearClosing::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($closing->id);

                if (! $locked instanceof FiscalYearClosing) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'CLOSING_NOT_FOUND',
                        'message' => 'Fiscal year closing record not found.',
                    ];
                }

                if ($locked->status !== 'CLOSED') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'CLOSING_ALREADY_REVERSED',
                        'message' => sprintf('Fiscal year %d closing has already been reversed.', $locked->fiscal_year),
                    ];
                }

                /** @var JournalEntry $origJournal */
                $origJournal = JournalEntry::query()
                    ->with('lines')
                    ->where('tenant_id', $tenant->id)
                    ->findOrFail($locked->closing_journal_entry_id);

                $contraLines = $origJournal->lines->map(static fn ($line): array => [
                    'coa_id' => $line->coa_id,
                    'debit' => (float) $line->credit,
                    'credit' => (float) $line->debit,
                    'memo' => sprintf('Reverse FY %d closing (%s): %s', $locked->fiscal_year, $origJournal->journal_number, $line->memo ?? ''),
                ])->all();

                $postingDate = Carbon::parse(sprintf('%04d-12-31', $locked->fiscal_year));
                $revJournal = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'YEAR_END_CLOSING_REVERSAL',
                    sourceId: $locked->id,
                    description: sprintf('Reversal of FY %d Closing %s (%s)', $locked->fiscal_year, $origJournal->journal_number, trim($reason)),
                    lines: $contraLines,
                    postingDate: $postingDate,
                    reversalOfJournalId: $origJournal->id,
                );

                $locked->forceFill([
                    'status' => 'REVERSED',
                    'reversal_journal_entry_id' => $revJournal->id,
                    'reversed_by' => $actor->id,
                    'reversed_at' => now(),
                    'reversal_reason' => trim($reason),
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'FISCAL_YEAR_CLOSING_REVERSED',
                    targetType: 'fiscal_year_closing',
                    targetId: $locked->id,
                    auditMetadata: [
                        'fiscal_year' => $locked->fiscal_year,
                        'original_journal_number' => $origJournal->journal_number,
                        'reversal_journal_number' => $revJournal->journal_number,
                        'reason' => trim($reason),
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'closing' => $locked->fresh([
                        'branch:id,code,name',
                        'retainedEarningsAccount:id,code,name',
                        'closingJournalEntry:id,journal_number,posting_date',
                        'reversalJournalEntry:id,journal_number,posting_date',
                        'closer:id,full_name',
                        'reverser:id,full_name',
                    ]),
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }
}
