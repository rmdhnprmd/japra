<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\EmployeeShortageClaim;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Executes Cash Settlement for Employee Cashier Shortage Claims
 * (Debit Cash/Bank, Credit 1145 Employee Receivable).
 */
final class SettleShortageClaimCashAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, claim: EmployeeShortageClaim}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        EmployeeShortageClaim $claim,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($claim->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $claim->branch_id)];
        }

        if (! in_array($claim->status, ['OPEN', 'PARTIALLY_SETTLED'], true)) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CLAIM_ALREADY_RESOLVED', 'message' => "Claim in status {$claim->status} cannot be settled."];
        }

        if ($claim->employee_user_id === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($claim->employee_user_id, $actor->id)];
        }

        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('ACCOUNTANT')) {
            if ($this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id)) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'error' => 'ACCOUNTANT_REQUIRED', 'message' => 'Shortage claim cash settlement must be verified by the Branch Accountant.'];
            }
        }

        $amount = round((float) $data['amount'], 4);
        if ($amount <= 0.0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_SETTLEMENT_AMOUNT',
                'message' => 'Settlement amount must be greater than 0.',
            ];
        }

        try {
            /** @var array{ok: true, claim: EmployeeShortageClaim}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $txResult */
            $txResult = DB::transaction(function () use ($tenant, $branch, $actor, $claim, $data, $amount, $ipAddress): array {
                $lockedClaim = EmployeeShortageClaim::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($claim->id);

                if (! $lockedClaim instanceof EmployeeShortageClaim) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CLAIM_NOT_FOUND', 'message' => 'Shortage claim not found.'];
                }

                if ($lockedClaim->branch_id !== $branch->id) {
                    return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $lockedClaim->branch_id)];
                }

                if (! in_array($lockedClaim->status, ['OPEN', 'PARTIALLY_SETTLED'], true)) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CLAIM_ALREADY_RESOLVED', 'message' => "Claim in status {$lockedClaim->status} cannot be settled."];
                }

                if ($lockedClaim->employee_user_id === $actor->id) {
                    return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($lockedClaim->employee_user_id, $actor->id)];
                }

                $remaining = round((float) $lockedClaim->remaining_balance, 4);
                if ($amount > ($remaining + 0.0001)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_SETTLEMENT_AMOUNT',
                        'message' => sprintf('Settlement amount (Rp %s) must be > 0 and <= remaining balance (Rp %s).', number_format($amount, 0, ',', '.'), number_format($remaining, 0, ',', '.')),
                    ];
                }

                $account = CashBankAccount::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($data['cash_bank_account_id']);

                if (! $account instanceof CashBankAccount) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_CASH_BANK_ACCOUNT',
                        'message' => 'Cash/Bank account not found in this branch.',
                    ];
                }

                if (! $account->is_active) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'CASH_BANK_ACCOUNT_INACTIVE',
                        'message' => "Cash/Bank account {$account->name} is inactive and cannot be used for settlement.",
                    ];
                }

                $account->forceFill([
                    'balance' => number_format(round((float) $account->balance + $amount, 4), 4, '.', ''),
                ])->save();

                $je = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'SHORTAGE_CLAIM_CASH',
                    sourceId: $lockedClaim->id,
                    description: "Shortage Claim Cash Settlement ({$lockedClaim->source_type})",
                    lines: [
                        ['coa_id' => $account->coa_id, 'debit' => $amount, 'memo' => "Cash settlement from employee into {$account->name}"],
                        ['coa_code' => SystemCoaCatalog::EMPLOYEE_RECEIVABLE, 'credit' => $amount, 'memo' => 'Employee receivable settled'],
                    ],
                );

                $newDeducted = round((float) $lockedClaim->deducted_amount + $amount, 4);
                $newRemaining = max(0.0, round($remaining - $amount, 4));
                $lockedClaim->forceFill([
                    'deducted_amount' => number_format($newDeducted, 4, '.', ''),
                    'remaining_balance' => number_format($newRemaining, 4, '.', ''),
                    'status' => $newRemaining < 0.0001 ? 'FULLY_SETTLED' : 'PARTIALLY_SETTLED',
                    'settlement_method' => 'CASH_SETTLEMENT',
                    'receipt_attachment_key' => $data['receipt_attachment_key'] ?? null,
                    'cash_bank_account_id' => $account->id,
                    'settlement_journal_entry_id' => $je->id,
                    'resolved_by' => $actor->id,
                    'resolved_at' => now(),
                    'resolution_notes' => $data['notes'] ?? null,
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'SHORTAGE_CLAIM_CASH_SETTLED',
                    targetType: 'employee_shortage_claim',
                    targetId: $lockedClaim->id,
                    auditMetadata: ['amount' => $amount, 'remaining_balance' => $newRemaining, 'status' => $lockedClaim->status],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'claim' => $lockedClaim];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_CASH_BANK_ACCOUNT', 'message' => $e->getMessage()];
        }

        if (! $txResult['ok']) {
            return $txResult;
        }

        return ['ok' => true, 'claim' => $txResult['claim']->fresh(['branch', 'employeeUser', 'resolver'])];
    }
}
