<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\EmployeeShortageClaim;
use Illuminate\Support\Facades\Schema;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves Employee Cashier Shortage Claims via 3 paths (PRD 05 §6.7.5 & PRD 10 row 63):
 * 1. CASH_SETTLEMENT (Debit Cash/Bank, Credit 1145 Employee Receivable)
 * 2. PAYROLL_DEDUCTION (<= 50% monthly gross salary cap per PP No. 36/2021 Pasal 65 + auto carry-forward)
 * 3. WRITE_OFF (exclusively Tenant Admin via Approval Inbox -> Debit 6105 Bad Debt Expense, Credit 1145)
 */
final class ResolveShortageClaimAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, claim: EmployeeShortageClaim}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function cashSettlement(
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

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, claim: EmployeeShortageClaim, deducted_this_cycle: float, carry_forward_balance: float}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function payrollDeduction(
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
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CLAIM_ALREADY_RESOLVED', 'message' => "Claim in status {$claim->status} cannot be deducted."];
        }

        if ($claim->employee_user_id === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($claim->employee_user_id, $actor->id)];
        }

        // Authoritative PP No. 36/2021 salary lookup: always prefer HR employees.monthly_base_salary
        // when present so callers cannot bypass the 50% cap by inflating monthly_gross_salary.
        $hrGrossSalary = 0.0;
        if (Schema::hasTable('employees')) {
            $hrGrossSalary = round((float) (DB::table('employees')
                ->where('tenant_id', $tenant->id)
                ->where('user_id', $claim->employee_user_id)
                ->value('monthly_base_salary') ?? 0.0), 4);
        }

        $grossSalary = $hrGrossSalary > 0.0
            ? $hrGrossSalary
            : (isset($data['monthly_gross_salary']) ? round((float) $data['monthly_gross_salary'], 4) : 0.0);

        if ($grossSalary <= 0.0) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'GROSS_SALARY_REQUIRED', 'message' => 'Employee monthly gross salary is required to enforce the PP 36/2021 50% deduction cap.'];
        }

        $maxPp36Cap = round($grossSalary * 0.50, 4);
        $autoCap = (bool) ($data['auto_cap'] ?? false);
        $grossSalarySource = $hrGrossSalary > 0.0 ? 'HR_EMPLOYEE_RECORD' : 'REQUEST_FALLBACK';

        /** @var array{ok: true, claim: EmployeeShortageClaim, deducted_this_cycle: float, carry_forward_balance: float}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $txResult */
        $txResult = DB::transaction(function () use ($tenant, $branch, $actor, $claim, $data, $maxPp36Cap, $autoCap, $grossSalarySource, $ipAddress): array {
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
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CLAIM_ALREADY_RESOLVED', 'message' => "Claim in status {$lockedClaim->status} cannot be deducted."];
            }

            if ($lockedClaim->employee_user_id === $actor->id) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($lockedClaim->employee_user_id, $actor->id)];
            }

            $remaining = round((float) $lockedClaim->remaining_balance, 4);
            if ($remaining < 0.0001) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CLAIM_ALREADY_RESOLVED', 'message' => 'Claim remaining balance is already settled.'];
            }

            $requested = isset($data['amount']) ? round((float) $data['amount'], 4) : min($remaining, $maxPp36Cap);

            if ($requested > ($maxPp36Cap + 0.0001) && ! $autoCap) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PP36_DEDUCTION_CAP_EXCEEDED',
                    'message' => sprintf(
                        'PP No. 36/2021 Pasal 65 cap exceeded: max deduction is 50%% of gross salary (Rp %s). Enable auto_cap to deduct the cap and carry forward the balance.',
                        number_format($maxPp36Cap, 0, ',', '.'),
                    ),
                ];
            }

            $deducted = min($remaining, $maxPp36Cap, $requested);
            $newRemaining = max(0.0, round($remaining - $deducted, 4));
            $newDeductedTotal = round((float) $lockedClaim->deducted_amount + $deducted, 4);

            $lockedClaim->forceFill([
                'deducted_amount' => number_format($newDeductedTotal, 4, '.', ''),
                'remaining_balance' => number_format($newRemaining, 4, '.', ''),
                'status' => $newRemaining < 0.0001 ? 'FULLY_SETTLED' : 'PARTIALLY_SETTLED',
                'last_payroll_batch_id' => $data['payroll_batch_id'] ?? $lockedClaim->last_payroll_batch_id,
                'settlement_method' => 'PAYROLL_DEDUCTION',
                'resolved_by' => $actor->id,
                'resolved_at' => now(),
                'resolution_notes' => $data['notes'] ?? 'Payroll deduction (PP 36/2021 <= 50% cap)',
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SHORTAGE_CLAIM_PAYROLL_DEDUCTED',
                targetType: 'employee_shortage_claim',
                targetId: $lockedClaim->id,
                auditMetadata: [
                    'deducted_this_cycle' => $deducted,
                    'carry_forward_balance' => $newRemaining,
                    'gross_salary_source' => $grossSalarySource,
                ],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'claim' => $lockedClaim,
                'deducted_this_cycle' => $deducted,
                'carry_forward_balance' => $newRemaining,
            ];
        });

        if (! $txResult['ok']) {
            return $txResult;
        }

        return [
            'ok' => true,
            'claim' => $txResult['claim']->fresh(['branch', 'employeeUser', 'resolver']),
            'deducted_this_cycle' => $txResult['deducted_this_cycle'],
            'carry_forward_balance' => $txResult['carry_forward_balance'],
        ];
    }

    /**
     * Submits a WRITE_OFF request to Tier 2 Tenant Admin Approval Inbox (Branch Manager cannot approve write-offs).
     *
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestWriteOff(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        EmployeeShortageClaim $claim,
        string $reason,
        ?string $ipAddress = null,
    ): array {
        if ($claim->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $claim->branch_id)];
        }

        if ($claim->employee_user_id === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($claim->employee_user_id, $actor->id)];
        }

        if (! in_array($claim->status, ['OPEN', 'PARTIALLY_SETTLED'], true)) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CLAIM_ALREADY_RESOLVED', 'message' => 'Claim is already resolved.'];
        }

        $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
            'subject_type' => 'SHORTAGE_CLAIM_WRITE_OFF',
            'subject_id' => $claim->id,
            'subject_reference' => 'CLM-'.substr($claim->id, 0, 8),
            'subject_summary' => "Write-off Shortage Claim ({$claim->source_type}): {$reason}",
            'amount' => (float) $claim->remaining_balance,
        ], $ipAddress);

        if (! $res['ok']) {
            return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
        }

        /** @var ApprovalItem $item */
        $item = $res['item'];
        $item->forceFill([
            'tier_level' => 2,
            'status' => 'ESCALATED',
            'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
            'action_payload' => ['reason' => $reason],
        ])->save();

        return ['ok' => true, 'approval_item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    public function applyApprovedWriteOff(ApprovalItem $item, User $taActor): void
    {
        $claim = EmployeeShortageClaim::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $claim instanceof EmployeeShortageClaim || ! in_array($claim->status, ['OPEN', 'PARTIALLY_SETTLED'], true)) {
            return;
        }

        $remaining = round((float) $claim->remaining_balance, 4);
        $je = null;
        if ($remaining >= 0.0001) {
            $je = $this->ledger->post(
                tenantId: $item->tenant_id,
                branchId: $claim->branch_id,
                actorId: $taActor->id,
                sourceType: 'SHORTAGE_CLAIM_WRITE_OFF',
                sourceId: $claim->id,
                description: "Shortage Claim Write-Off ({$item->subject_reference})",
                lines: [
                    ['coa_code' => SystemCoaCatalog::BAD_DEBT_EXPENSE, 'debit' => $remaining, 'memo' => 'Bad debt write-off of cashier shortage'],
                    ['coa_code' => SystemCoaCatalog::EMPLOYEE_RECEIVABLE, 'credit' => $remaining, 'memo' => 'Clear employee receivable'],
                ],
            );
        }

        $claim->forceFill([
            'remaining_balance' => '0.0000',
            'status' => 'WRITTEN_OFF',
            'settlement_method' => 'WRITE_OFF',
            'settlement_journal_entry_id' => $je?->id,
            'resolved_by' => $taActor->id,
            'resolved_at' => now(),
            'resolution_notes' => (string) ($item->decision_notes ?? ($item->action_payload['reason'] ?? 'Approved write-off by Tenant Admin')),
        ])->save();
    }
}
