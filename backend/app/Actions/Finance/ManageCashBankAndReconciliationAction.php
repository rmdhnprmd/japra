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
use App\Models\ChartOfAccount;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Cash/Bank accounts and Bank Statement Reconciliations (PRD 18 §5.3 & PRD 10 row 70).
 */
final class ManageCashBankAndReconciliationAction
{
    public function __construct(
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, account: CashBankAccount}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function createAccount(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $accountType = strtoupper((string) $data['account_type']);
        $defaultCode = $accountType === 'CASH' ? SystemCoaCatalog::CASH : SystemCoaCatalog::BANK;

        $coa = null;
        if (! empty($data['coa_id'])) {
            $coa = ChartOfAccount::query()
                ->where('tenant_id', $tenant->id)
                ->where(static fn ($q) => $q->whereNull('branch_id')->orWhere('branch_id', $branch->id))
                ->find($data['coa_id']);
        } elseif (! empty($data['coa_code'])) {
            $coa = ChartOfAccount::query()
                ->where('tenant_id', $tenant->id)
                ->where(static fn ($q) => $q->whereNull('branch_id')->orWhere('branch_id', $branch->id))
                ->where('code', strtoupper((string) $data['coa_code']))
                ->first();
        } else {
            $coa = $this->coaCatalog->ensureAccount($tenant->id, $defaultCode);
        }

        if (! $coa instanceof ChartOfAccount) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'COA_NOT_FOUND', 'message' => 'Linked Chart of Account was not found in the active branch scope.'];
        }

        if (strtoupper((string) $coa->account_type) !== 'ASSET') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_CASH_BANK_COA_TYPE', 'message' => 'Cash/Bank account must link to an ASSET Chart of Account.'];
        }

        $openingBalance = round((float) ($data['opening_balance'] ?? 0), 4);

        try {
            $account = DB::transaction(function () use ($tenant, $branch, $actor, $coa, $accountType, $openingBalance, $data, $ipAddress): CashBankAccount {
                $account = CashBankAccount::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'coa_id' => $coa->id,
                    'name' => trim((string) $data['name']),
                    'account_type' => $accountType,
                    'bank_name' => $data['bank_name'] ?? null,
                    'account_number' => $data['account_number'] ?? null,
                    'balance' => number_format($openingBalance, 4, '.', ''),
                    'is_active' => true,
                ]);

                if ($openingBalance >= 0.0001) {
                    $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'OPENING_BALANCE',
                        sourceId: $account->id,
                        description: "Opening balance for {$account->name}",
                        lines: [
                            ['coa_id' => $coa->id, 'debit' => $openingBalance, 'memo' => "Initial balance {$account->name}"],
                            ['coa_code' => SystemCoaCatalog::OPENING_BALANCE_EQUITY, 'credit' => $openingBalance, 'memo' => 'Opening Balance Equity (3999)'],
                        ],
                    );
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CASH_BANK_ACCOUNT_CREATED',
                    targetType: 'cash_bank_account',
                    targetId: $account->id,
                    auditMetadata: ['name' => $account->name, 'account_type' => $accountType, 'opening_balance' => $openingBalance],
                    ipAddress: $ipAddress,
                );

                return $account->load(['branch', 'account']);
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return ['ok' => true, 'account' => $account];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, reconciliation: BankReconciliation}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function createReconciliation(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $account = CashBankAccount::query()->where('tenant_id', $tenant->id)->find($data['cash_bank_account_id']);
        if (! $account instanceof CashBankAccount) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CASH_BANK_ACCOUNT_NOT_FOUND', 'message' => 'Cash/Bank account not found.'];
        }

        if ($account->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $account->branch_id)];
        }

        $rec = DB::transaction(function () use ($tenant, $branch, $actor, $account, $data, $ipAddress): BankReconciliation {
            $bookBalance = round((float) $account->balance, 4);
            $stmtBalance = round((float) $data['statement_ending_balance'], 4);
            $diff = round($stmtBalance - $bookBalance, 4);

            $rec = BankReconciliation::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'cash_bank_account_id' => $account->id,
                'reconciliation_number' => $this->numberGenerator->next($tenant->id, 'bank_reconciliations', 'reconciliation_number', 'REC'),
                'statement_date' => $data['statement_date'],
                'statement_ending_balance' => number_format($stmtBalance, 4, '.', ''),
                'book_balance_snapshot' => number_format($bookBalance, 4, '.', ''),
                'difference_amount' => number_format($diff, 4, '.', ''),
                'status' => 'IN_PROGRESS',
                'notes' => $data['notes'] ?? null,
                'reconciled_by' => $actor->id,
            ]);

            foreach ($data['lines'] as $row) {
                BankStatementLine::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'bank_reconciliation_id' => $rec->id,
                    'line_date' => $row['line_date'],
                    'reference_no' => $row['reference_no'] ?? null,
                    'description' => trim((string) $row['description']),
                    'amount' => number_format(round((float) $row['amount'], 4), 4, '.', ''),
                    'direction' => strtoupper((string) $row['direction']),
                    'is_matched' => false,
                ]);
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'BANK_RECONCILIATION_STARTED',
                targetType: 'bank_reconciliation',
                targetId: $rec->id,
                auditMetadata: ['reconciliation_number' => $rec->reconciliation_number, 'difference_amount' => $diff],
                ipAddress: $ipAddress,
            );

            return $rec->load(['branch', 'cashBankAccount.account', 'lines']);
        });

        return ['ok' => true, 'reconciliation' => $rec];
    }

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
                $lines = $diff < 0
                    ? [
                        ['coa_code' => SystemCoaCatalog::BANK_ADMIN_EXPENSE, 'debit' => $absDiff, 'memo' => "Bank fee/adj {$rec->reconciliation_number}"],
                        ['coa_id' => $account->coa_id, 'credit' => $absDiff, 'memo' => "Reconcile {$account->name}"],
                    ]
                    : [
                        ['coa_id' => $account->coa_id, 'debit' => $absDiff, 'memo' => "Bank interest/adj {$rec->reconciliation_number}"],
                        ['coa_code' => SystemCoaCatalog::BANK_ADMIN_EXPENSE, 'credit' => $absDiff, 'memo' => "Reconcile credit {$rec->reconciliation_number}"],
                    ];

                $this->ledger->post(
                    tenantId: $item->tenant_id,
                    branchId: $rec->branch_id,
                    actorId: $approver->id,
                    sourceType: 'BANK_RECONCILIATION',
                    sourceId: $rec->id,
                    description: "Bank Reconciliation adjustment {$rec->reconciliation_number}",
                    lines: $lines,
                );

                $account->forceFill([
                    'balance' => number_format(round((float) $account->balance + $diff, 4), 4, '.', ''),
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

