<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\BankReconciliation;
use App\Models\BankStatementLine;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Orchestrates Cash/Bank accounts and Bank Statement Reconciliations (PRD 18 §5.3 & PRD 10 row 70).
 */
final class ManageCashBankAndReconciliationAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly CreateCashBankAccountAction $createAccountAction,
        private readonly ReconcileBankStatementAction $reconcileAction,
        private readonly TransferCashBankFundsAction $transferAction,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, account: CashBankAccount, opening_balance_approval_item_id?: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function createAccount(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->createAccountAction->execute($tenant, $branch, $actor, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, reconciliation: BankReconciliation}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function createReconciliation(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        /** @var array{ok: true, reconciliation: BankReconciliation}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $result */
        $result = DB::transaction(function () use ($tenant, $branch, $actor, $data, $ipAddress): array {
            $account = CashBankAccount::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($data['cash_bank_account_id']);

            if (! $account instanceof CashBankAccount) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CASH_BANK_ACCOUNT_NOT_FOUND', 'message' => 'Cash/Bank account not found.'];
            }

            if ($account->branch_id !== $branch->id) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $account->branch_id)];
            }

            if (! $account->is_active) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CASH_BANK_ACCOUNT_INACTIVE', 'message' => "Cash/Bank account {$account->name} is inactive and cannot be reconciled."];
            }

            $hasActiveReconciliation = BankReconciliation::query()
                ->where('tenant_id', $tenant->id)
                ->where('cash_bank_account_id', $account->id)
                ->whereIn('status', ['IN_PROGRESS', 'PENDING_APPROVAL'])
                ->exists();

            if ($hasActiveReconciliation) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'ACTIVE_RECONCILIATION_EXISTS',
                    'message' => "Account {$account->name} already has an active bank reconciliation in progress or pending approval.",
                ];
            }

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

            return ['ok' => true, 'reconciliation' => $rec->load(['branch', 'cashBankAccount.account', 'lines'])];
        });

        return $result;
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
        return $this->reconcileAction->matchAndComplete($tenant, $branch, $actor, $rec, $data, $ipAddress);
    }

    public function applyApprovedAdjustment(ApprovalItem $item, User $approver): void
    {
        $this->reconcileAction->applyApprovedAdjustment($item, $approver);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, account: CashBankAccount}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function updateAccount(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        CashBankAccount $account,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($account->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $account->branch_id)];
        }

        /** @var array{ok: true, account: CashBankAccount}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $result */
        $result = DB::transaction(function () use ($tenant, $branch, $actor, $account, $data, $ipAddress): array {
            $locked = CashBankAccount::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($account->id);

            if (! $locked instanceof CashBankAccount) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CASH_BANK_ACCOUNT_NOT_FOUND', 'message' => 'Cash/Bank account not found.'];
            }

            if ($locked->branch_id !== $branch->id) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $locked->branch_id)];
            }

            $before = [
                'name' => $locked->name,
                'bank_name' => $locked->bank_name,
                'account_number' => $locked->account_number,
            ];

            $newName = trim((string) $data['name']);
            $newBankName = array_key_exists('bank_name', $data)
                ? (trim((string) ($data['bank_name'] ?? '')) ?: null)
                : $locked->bank_name;
            $newAccountNumber = array_key_exists('account_number', $data)
                ? (trim((string) ($data['account_number'] ?? '')) ?: null)
                : $locked->account_number;

            $locked->forceFill([
                'name' => $newName,
                'bank_name' => $newBankName,
                'account_number' => $newAccountNumber,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: 'CASH_BANK_ACCOUNT_UPDATED',
                targetType: 'cash_bank_account',
                targetId: $locked->id,
                auditMetadata: [
                    'before' => $before,
                    'after' => [
                        'name' => $locked->name,
                        'bank_name' => $locked->bank_name,
                        'account_number' => $locked->account_number,
                    ],
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'account' => $locked->fresh(['branch', 'account'])];
        });

        return $result;
    }

    /**
     * @return array{ok: true, account: CashBankAccount}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function updateAccountStatus(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        CashBankAccount $account,
        bool $isActive,
        ?string $ipAddress = null,
    ): array {
        if ($account->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $account->branch_id)];
        }

        /** @var array{ok: true, account: CashBankAccount}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $result */
        $result = DB::transaction(function () use ($tenant, $branch, $actor, $account, $isActive, $ipAddress): array {
            $locked = CashBankAccount::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($account->id);

            if (! $locked instanceof CashBankAccount) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CASH_BANK_ACCOUNT_NOT_FOUND', 'message' => 'Cash/Bank account not found.'];
            }

            if ($locked->branch_id !== $branch->id) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $locked->branch_id)];
            }

            if (! $isActive) {
                $hasActiveReconciliation = BankReconciliation::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('cash_bank_account_id', $locked->id)
                    ->whereIn('status', ['IN_PROGRESS', 'PENDING_APPROVAL'])
                    ->exists();

                if ($hasActiveReconciliation) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'CASH_BANK_ACTIVE_RECONCILIATION',
                        'message' => "Account {$locked->name} has an active bank reconciliation and cannot be archived.",
                    ];
                }

                if (abs((float) $locked->balance) >= 0.01) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'CASH_BANK_NON_ZERO_BALANCE',
                        'message' => sprintf(
                            'Account %s still has a balance of Rp %s. Transfer the balance to zero before archiving.',
                            $locked->name,
                            number_format((float) $locked->balance, 0, ',', '.'),
                        ),
                    ];
                }
            }

            $previous = (bool) $locked->is_active;
            $locked->forceFill(['is_active' => $isActive])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: $isActive ? 'CASH_BANK_ACCOUNT_REACTIVATED' : 'CASH_BANK_ACCOUNT_DEACTIVATED',
                targetType: 'cash_bank_account',
                targetId: $locked->id,
                auditMetadata: [
                    'name' => $locked->name,
                    'before_is_active' => $previous,
                    'after_is_active' => $isActive,
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'account' => $locked->fresh(['branch', 'account'])];
        });

        return $result;
    }

    /**
     * @return array{ok: true, reconciliation: BankReconciliation}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function cancelReconciliation(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        BankReconciliation $rec,
        ?string $ipAddress = null,
    ): array {
        if ($rec->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $rec->branch_id)];
        }

        /** @var array{ok: true, reconciliation: BankReconciliation}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $result */
        $result = DB::transaction(function () use ($tenant, $branch, $actor, $rec, $ipAddress): array {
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

            if (! in_array($locked->status, ['IN_PROGRESS', 'DRAFT'], true)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'RECONCILIATION_NOT_CANCELLABLE',
                    'message' => "Reconciliation {$locked->reconciliation_number} in status {$locked->status} cannot be cancelled.",
                ];
            }

            $previousStatus = $locked->status;
            $locked->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: 'BANK_RECONCILIATION_CANCELLED',
                targetType: 'bank_reconciliation',
                targetId: $locked->id,
                auditMetadata: [
                    'reconciliation_number' => $locked->reconciliation_number,
                    'previous_status' => $previousStatus,
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'reconciliation' => $locked->fresh(['branch', 'cashBankAccount.account', 'lines'])];
        });

        return $result;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, journal: JournalEntry, source_account: CashBankAccount, destination_account: CashBankAccount}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function transferFunds(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->transferAction->execute($tenant, $branch, $actor, $data, $ipAddress);
    }
}
