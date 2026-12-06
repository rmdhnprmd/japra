<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\BankReconciliation;
use App\Models\BankStatementLine;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Matches Bank Statement lines, finalizes zero-diff reconciliations, submits variance adjustments
 * to Approval Inbox, and posts approved Bank Reconciliation GL adjustments.
 */
final class ReconcileBankStatementAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, reconciliation: BankReconciliation, approval_item_id?: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function matchAndComplete(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        BankReconciliation $rec,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($rec->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $rec->branch_id)];
        }

        $journalIds = [];
        foreach ($data['matches'] ?? [] as $match) {
            if (! empty($match['journal_entry_id'])) {
                $journalIds[] = (string) $match['journal_entry_id'];
            }
        }
        $journalIds = array_values(array_unique($journalIds));
        if ($journalIds !== []) {
            $validJournalCount = JournalEntry::query()
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->whereIn('id', $journalIds)
                ->count();

            if ($validJournalCount !== count($journalIds)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_MATCHED_JOURNAL_ENTRY',
                    'message' => 'One or more matched journal entries do not exist in the active branch scope.',
                ];
            }
        }

        $createAdj = (bool) ($data['create_adjustment_for_diff'] ?? false);

        try {
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $rec, $data, $createAdj, $ipAddress): array {
                $locked = BankReconciliation::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($rec->id);

                if (! $locked instanceof BankReconciliation) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'RECONCILIATION_NOT_FOUND', 'message' => 'Bank reconciliation not found.'];
                }

                if ($locked->branch_id !== $branch->id) {
                    return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $locked->branch_id)];
                }

                if ($locked->status !== 'IN_PROGRESS') {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RECONCILIATION_NOT_IN_PROGRESS', 'message' => 'Only IN_PROGRESS reconciliations can be matched or finalized.'];
                }

                $diff = round((float) $locked->difference_amount, 4);
                if (abs($diff) >= 0.01 && ! $createAdj) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'RECONCILIATION_DIFFERENCE_UNRESOLVED',
                        'message' => sprintf(
                            'Statement ending balance differs from book balance by Rp %s. Enable create_adjustment_for_diff to submit a bank fee/interest adjustment for approval.',
                            number_format($diff, 0, ',', '.'),
                        ),
                    ];
                }

                foreach ($data['matches'] ?? [] as $match) {
                    BankStatementLine::query()
                        ->where('tenant_id', $tenant->id)
                        ->where('bank_reconciliation_id', $locked->id)
                        ->where('id', $match['statement_line_id'])
                        ->update([
                            'is_matched' => true,
                            'matched_journal_entry_id' => $match['journal_entry_id'] ?? null,
                        ]);
                }

                if (abs($diff) < 0.01) {
                    $locked->forceFill([
                        'status' => 'RECONCILED',
                        'reconciled_by' => $actor->id,
                        'reconciled_at' => now(),
                    ])->save();

                    CashBankAccount::query()
                        ->where('tenant_id', $tenant->id)
                        ->where('id', $locked->cash_bank_account_id)
                        ->update([
                            'last_reconciled_at' => now(),
                            'last_reconciled_balance' => $locked->statement_ending_balance,
                        ]);

                    $this->auditLogger->logTenantEvent(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        eventType: 'BANK_RECONCILIATION_COMPLETED',
                        targetType: 'bank_reconciliation',
                        targetId: $locked->id,
                        auditMetadata: ['reconciliation_number' => $locked->reconciliation_number],
                        ipAddress: $ipAddress,
                    );

                    return ['ok' => true, 'reconciliation' => $locked->fresh(['branch', 'cashBankAccount.account', 'lines'])];
                }

                $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                    'subject_type' => 'BANK_RECONCILIATION_ADJ',
                    'subject_id' => $locked->id,
                    'subject_reference' => $locked->reconciliation_number,
                    'subject_summary' => sprintf(
                        'Bank Reconciliation adjustment (%s): diff Rp %s',
                        $locked->reconciliation_number,
                        number_format($diff, 0, ',', '.'),
                    ),
                    'amount' => abs($diff),
                ], $ipAddress);

                if (! $approvalRes['ok']) {
                    throw new DomainBlockException($approvalRes['block'], $approvalRes['status']);
                }

                /** @var ApprovalItem $item */
                $item = $approvalRes['item'];
                $item->forceFill([
                    'action_payload' => [
                        'difference_amount' => $diff,
                        'notes' => $data['adjustment_notes'] ?? 'Bank reconciliation fee/interest adjustment',
                    ],
                ])->save();

                $locked->forceFill(['status' => 'PENDING_APPROVAL'])->save();

                return [
                    'ok' => true,
                    'reconciliation' => $locked->fresh(['branch', 'cashBankAccount.account', 'lines']),
                    'approval_item_id' => $item->id,
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }

    public function applyApprovedAdjustment(ApprovalItem $item, User $approver): void
    {
        DB::transaction(function () use ($item, $approver): void {
            $rec = BankReconciliation::query()
                ->where('tenant_id', $item->tenant_id)
                ->lockForUpdate()
                ->find($item->subject_id);

            if (! $rec instanceof BankReconciliation || $rec->status !== 'PENDING_APPROVAL') {
                return;
            }

            $account = CashBankAccount::query()
                ->where('tenant_id', $item->tenant_id)
                ->lockForUpdate()
                ->find($rec->cash_bank_account_id);

            if (! $account instanceof CashBankAccount) {
                return;
            }

            $diff = round((float) $rec->difference_amount, 4);
            $absDiff = abs($diff);
            if ($absDiff >= 0.01) {
                $newBalance = round((float) $account->balance + $diff, 4);
                if ($newBalance < -0.0001) {
                    throw new \InvalidArgumentException(sprintf(
                        'Bank reconciliation adjustment would result in a negative balance for %s (current: Rp %s, diff: Rp %s).',
                        $account->name,
                        number_format((float) $account->balance, 0, ',', '.'),
                        number_format($diff, 0, ',', '.'),
                    ));
                }

                $lines = $diff < 0
                    ? [
                        ['coa_code' => SystemCoaCatalog::BANK_ADMIN_EXPENSE, 'debit' => $absDiff, 'memo' => "Bank fee/adj {$rec->reconciliation_number}"],
                        ['coa_id' => $account->coa_id, 'credit' => $absDiff, 'memo' => "Reconcile {$account->name}"],
                    ]
                    : [
                        ['coa_id' => $account->coa_id, 'debit' => $absDiff, 'memo' => "Bank interest/adj {$rec->reconciliation_number}"],
                        ['coa_code' => SystemCoaCatalog::OTHER_INCOME, 'credit' => $absDiff, 'memo' => "Bank interest/other income {$rec->reconciliation_number}"],
                    ];

                $this->ledger->post(
                    tenantId: $item->tenant_id,
                    branchId: $rec->branch_id,
                    actorId: $approver->id,
                    sourceType: 'BANK_RECONCILIATION',
                    sourceId: $rec->id,
                    description: "Bank Reconciliation adjustment {$rec->reconciliation_number}",
                    lines: $lines,
                    postingDate: Carbon::parse((string) $rec->statement_date),
                );

                $account->forceFill([
                    'balance' => number_format($newBalance, 4, '.', ''),
                    'last_reconciled_at' => now(),
                    'last_reconciled_balance' => $rec->statement_ending_balance,
                ])->save();
            }

            $rec->forceFill([
                'status' => 'RECONCILED',
                'approved_by' => $approver->id,
                'reconciled_at' => now(),
            ])->save();
        });
    }
}
