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
            $coa = $this->resolveCoa($tenant->id, $row['coa_id'] ?? null, $row['coa_code'] ?? null);
            if (! $coa instanceof ChartOfAccount) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'COA_NOT_FOUND', 'message' => 'One or more COA accounts were not found.'];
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

        $amount = round($debitSum, 4);
        $description = trim((string) $data['description']);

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

        if (! $hasAccountant && $tenant->sod_profile === 'STRICT' && (int) $item->tier_level !== 2) {
            $item->forceFill([
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
            ])->save();
        }

        $item->forceFill([
            'action_payload' => [
                'posting_date' => $postingDate->toDateString(),
                'description' => $description,
                'lines' => $normalizedLines,
            ],
        ])->save();

        return ['ok' => true, 'approval_item' => $item->fresh(['branch', 'maker', 'decider'])];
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

        $alreadyReversed = JournalEntry::query()
            ->where('tenant_id', $tenant->id)
            ->where('reversal_of_journal_id', $original->id)
            ->exists();

        if ($alreadyReversed) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'JOURNAL_ALREADY_REVERSED', 'message' => "Journal {$original->journal_number} has already been reversed."];
        }

        $original->loadMissing('lines.account');
        $reversedLines = $original->lines->map(static fn ($line): array => [
            'coa_id' => $line->coa_id,
            'debit' => (float) $line->credit,
            'credit' => (float) $line->debit,
            'memo' => "Reversal of {$original->journal_number}: ".($line->memo ?? ''),
        ])->all();

        $postingDate = ! empty($data['posting_date'])
            ? Carbon::parse((string) $data['posting_date'])
            : now();

        try {
            $reversal = DB::transaction(function () use ($tenant, $branch, $actor, $original, $reversedLines, $postingDate, $data, $ipAddress): JournalEntry {
                $je = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'REVERSAL',
                    sourceId: $original->id,
                    description: sprintf('Reversal of %s (%s)', $original->journal_number, trim((string) $data['reason'])),
                    lines: $reversedLines,
                    postingDate: $postingDate,
                    reversalOfJournalId: $original->id,
                );

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'JOURNAL_ENTRY_REVERSED',
                    targetType: 'journal_entry',
                    targetId: $je->id,
                    auditMetadata: [
                        'original_journal_id' => $original->id,
                        'original_journal_number' => $original->journal_number,
                        'reversal_journal_number' => $je->journal_number,
                        'reason' => trim((string) $data['reason']),
                    ],
                    ipAddress: $ipAddress,
                );

                return $je;
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return ['ok' => true, 'reversal' => $reversal];
    }

    private function resolveCoa(string $tenantId, ?string $coaId, ?string $coaCode): ?ChartOfAccount
    {
        if ($coaId !== null && $coaId !== '') {
            return ChartOfAccount::query()->where('tenant_id', $tenantId)->find($coaId);
        }
        if ($coaCode !== null && $coaCode !== '') {
            return ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', strtoupper(trim($coaCode)))->first();
        }

        return null;
    }
}

