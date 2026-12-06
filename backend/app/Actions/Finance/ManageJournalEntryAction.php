<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Manages General Ledger Manual Journals (via Approval Inbox MANUAL_JOURNAL)
 * and Append-Only Reversals (never mutating posted journal_entries) (PRD 10 rows 64, 66 & PRD 18 §5.4).
 */
final class ManageJournalEntryAction
{
    public function __construct(
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submitManualJournal(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $postingDate = Carbon::parse((string) $data['posting_date']);
        $periodCheck = $this->periodGuard->assertPostingAllowed($tenant->id, $branch->id, $postingDate);
        if (! $periodCheck['ok']) {
            return ['ok' => false, 'status' => $periodCheck['status'], 'block' => $periodCheck['block']];
        }

        $debitSum = 0.0;
        $creditSum = 0.0;
        $normalizedLines = [];

        foreach ($data['lines'] as $row) {
            $coa = $this->resolveCoa($tenant->id, $branch->id, $row['coa_id'] ?? null, $row['coa_code'] ?? null);
            if (! $coa instanceof ChartOfAccount) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'COA_NOT_FOUND', 'message' => 'One or more COA accounts were not found in the active branch scope.'];
            }
            if (! $coa->is_active) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'COA_ACCOUNT_INACTIVE',
                    'message' => sprintf('Chart of Account [%s - %s] is archived and cannot be used for new manual journals.', $coa->code, $coa->name),
                ];
            }

            $debit = round((float) ($row['debit'] ?? 0), 4);
            $credit = round((float) ($row['credit'] ?? 0), 4);
            if ($debit <= 0.0 && $credit <= 0.0) {
                continue;
            }
            if ($debit > 0.0 && $credit > 0.0) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_JOURNAL_LINE', 'message' => 'A journal line cannot have both debit and credit > 0.'];
            }

            $debitSum += $debit;
            $creditSum += $credit;
            $normalizedLines[] = [
                'coa_id' => $coa->id,
                'coa_code' => $coa->code,
                'debit' => $debit,
                'credit' => $credit,
                'memo' => $row['memo'] ?? null,
            ];
        }

        if (count($normalizedLines) < 2 || abs($debitSum - $creditSum) > 0.0001) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'UNBALANCED_JOURNAL_ENTRY',
                'message' => sprintf('Manual journal must balance (Debit %.2f != Credit %.2f) and have at least 2 lines.', $debitSum, $creditSum),
            ];
        }

        $netByCoa = [];
        foreach ($normalizedLines as $line) {
            $coaId = $line['coa_id'];
            $netByCoa[$coaId] = ($netByCoa[$coaId] ?? 0.0) + $line['debit'] - $line['credit'];
        }
        $nonZeroNetAccounts = array_filter(
            $netByCoa,
            static fn (float $net): bool => abs($net) > 0.0001,
        );
        if (count($netByCoa) < 2 || count($nonZeroNetAccounts) < 2) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SELF_OFFSETTING_JOURNAL_ENTRY',
                'message' => 'Manual journal must involve at least two distinct accounts with non-zero net debit/credit impact.',
            ];
        }

        $amount = round($debitSum, 4);
        $description = trim((string) $data['description']);

        $txResult = DB::transaction(function () use ($tenant, $actor, $branch, $postingDate, $description, $amount, $normalizedLines, $ipAddress): array {
            $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'MANUAL_JOURNAL',
                'subject_reference' => 'MJ-'.$postingDate->format('Ymd'),
                'subject_summary' => $description,
                'amount' => $amount,
            ], $ipAddress);

            if (! $res['ok']) {
                return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
            }

            /** @var ApprovalItem $item */
            $item = $res['item'];
            $hasAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id);

            $updates = [
                'action_payload' => [
                    'posting_date' => $postingDate->toDateString(),
                    'description' => $description,
                    'lines' => $normalizedLines,
                ],
            ];

            if (! $hasAccountant && $tenant->sod_profile === 'STRICT' && (int) $item->tier_level !== 2) {
                $updates['tier_level'] = 2;
                $updates['status'] = 'ESCALATED';
                $updates['rule_code'] = RuleCode::SOD_NO_INDEPENDENT_CHECKER->value;
            }

            $item->forceFill($updates)->save();

            return ['ok' => true, 'item' => $item];
        });

        if (! $txResult['ok']) {
            return $txResult;
        }

        return ['ok' => true, 'approval_item' => $txResult['item']->fresh(['branch', 'maker', 'decider'])];
    }

    public function postApprovedManualJournal(ApprovalItem $item, User $approver): ?JournalEntry
    {
        $payload = $item->action_payload;
        if (! is_array($payload) || empty($payload['lines'])) {
            return null;
        }

        return $this->ledger->post(
            tenantId: $item->tenant_id,
            branchId: $item->branch_id,
            actorId: $approver->id,
            sourceType: 'MANUAL',
            sourceId: $item->id,
            description: (string) ($payload['description'] ?? 'Manual Journal Entry'),
            lines: $payload['lines'],
            postingDate: Carbon::parse((string) ($payload['posting_date'] ?? now()->toDateString())),
        );
    }

    /**
     * Appends an immutable reversal journal entry without updating or deleting the original journal.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, reversal: JournalEntry}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function reverse(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        JournalEntry $original,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($original->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'BRANCH_MISMATCH', 'message' => 'Journal belongs to another branch.'];
        }

        $postingDate = ! empty($data['posting_date'])
            ? Carbon::parse((string) $data['posting_date'])
            : now();

        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $original, $postingDate, $data, $ipAddress): array {
                // journal_entries is append-only in PostgreSQL 9-role RBAC (no UPDATE privilege for FOR UPDATE),
                // so serialize concurrent reversal attempts using a transaction-scoped advisory lock.
                DB::statement(
                    "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
                    ["journal_reversal:{$original->id}"],
                );

                $lockedOriginal = JournalEntry::query()
                    ->where('tenant_id', $tenant->id)
                    ->find($original->id);

                if (! $lockedOriginal instanceof JournalEntry) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'JOURNAL_NOT_FOUND', 'message' => 'Journal entry not found.'];
                }

                if ($lockedOriginal->branch_id !== $branch->id) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'BRANCH_MISMATCH', 'message' => 'Journal belongs to another branch.'];
                }

                $alreadyReversed = JournalEntry::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('reversal_of_journal_id', $lockedOriginal->id)
                    ->exists();

                if ($alreadyReversed) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'JOURNAL_ALREADY_REVERSED', 'message' => "Journal {$lockedOriginal->journal_number} has already been reversed."];
                }

                $lockedOriginal->loadMissing('lines.account');
                $reversedLines = $lockedOriginal->lines->map(static fn ($line): array => [
                    'coa_id' => $line->coa_id,
                    'debit' => (float) $line->credit,
                    'credit' => (float) $line->debit,
                    'memo' => "Reversal of {$lockedOriginal->journal_number}: ".($line->memo ?? ''),
                ])->all();

                $je = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'REVERSAL',
                    sourceId: $lockedOriginal->id,
                    description: sprintf('Reversal of %s (%s)', $lockedOriginal->journal_number, trim((string) $data['reason'])),
                    lines: $reversedLines,
                    postingDate: $postingDate,
                    reversalOfJournalId: $lockedOriginal->id,
                );

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'JOURNAL_ENTRY_REVERSED',
                    targetType: 'journal_entry',
                    targetId: $je->id,
                    auditMetadata: [
                        'original_journal_id' => $lockedOriginal->id,
                        'original_journal_number' => $lockedOriginal->journal_number,
                        'reversal_journal_number' => $je->journal_number,
                        'reason' => trim((string) $data['reason']),
                    ],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'reversal' => $je];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }

    private function resolveCoa(string $tenantId, string $branchId, ?string $coaId, ?string $coaCode): ?ChartOfAccount
    {
        $scopedQuery = ChartOfAccount::query()
            ->where('tenant_id', $tenantId)
            ->where(static function ($q) use ($branchId): void {
                $q->whereNull('branch_id')->orWhere('branch_id', $branchId);
            });

        if ($coaId !== null && $coaId !== '') {
            return (clone $scopedQuery)->find($coaId);
        }
        if ($coaCode !== null && $coaCode !== '') {
            return (clone $scopedQuery)->where('code', strtoupper(trim($coaCode)))->first();
        }

        return null;
    }
}
