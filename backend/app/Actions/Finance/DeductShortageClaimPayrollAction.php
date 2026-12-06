<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\EmployeeShortageClaim;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpFoundation\Response;

/**
 * Executes Payroll Deduction for Employee Cashier Shortage Claims enforcing
 * the PP No. 36/2021 Pasal 65 cumulative 50% monthly gross salary cap and batch idempotency.
 */
final class DeductShortageClaimPayrollAction
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, claim: EmployeeShortageClaim, deducted_this_cycle: float, carry_forward_balance: float}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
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
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CLAIM_ALREADY_RESOLVED', 'message' => "Claim in status {$claim->status} cannot be deducted."];
        }

        if ($claim->employee_user_id === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($claim->employee_user_id, $actor->id)];
        }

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

            DB::statement(
                "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
                ["shortage_payroll_cap:{$tenant->id}:{$lockedClaim->employee_user_id}"],
            );

            $payrollBatchId = ! empty($data['payroll_batch_id']) ? (string) $data['payroll_batch_id'] : null;
            if ($payrollBatchId !== null) {
                $alreadyDeductedInBatch = $lockedClaim->last_payroll_batch_id === $payrollBatchId
                    || DB::table('activity_logs')
                        ->where('tenant_id', $tenant->id)
                        ->where('event_type', 'SHORTAGE_CLAIM_PAYROLL_DEDUCTED')
                        ->where('target_id', $lockedClaim->id)
                        ->whereRaw("audit_metadata->>'payroll_batch_id' = ?", [$payrollBatchId])
                        ->exists();

                if ($alreadyDeductedInBatch) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_CONFLICT,
                        'error' => 'DUPLICATE_PAYROLL_BATCH_DEDUCTION',
                        'message' => 'A payroll deduction for this shortage claim has already been recorded in the specified payroll batch.',
                    ];
                }
            }

            $employeeClaimIds = EmployeeShortageClaim::query()
                ->where('tenant_id', $tenant->id)
                ->where('employee_user_id', $lockedClaim->employee_user_id)
                ->pluck('id')
                ->all();

            $deductedThisMonth = round((float) (DB::table('activity_logs')
                ->where('tenant_id', $tenant->id)
                ->where('event_type', 'SHORTAGE_CLAIM_PAYROLL_DEDUCTED')
                ->whereIn('target_id', $employeeClaimIds)
                ->where('created_at', '>=', now()->startOfMonth())
                ->selectRaw("COALESCE(SUM(COALESCE((audit_metadata->>'deducted_this_cycle')::numeric, 0)), 0) as total_deducted")
                ->value('total_deducted') ?? 0.0), 4);

            $remainingMonthlyCap = max(0.0, round($maxPp36Cap - $deductedThisMonth, 4));
            if ($remainingMonthlyCap < 0.0001) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PP36_DEDUCTION_CAP_EXCEEDED',
                    'message' => sprintf(
                        'PP No. 36/2021 Pasal 65 monthly cap exhausted: Rp %s of Rp %s (50%% of gross salary) has already been deducted this month.',
                        number_format($deductedThisMonth, 0, ',', '.'),
                        number_format($maxPp36Cap, 0, ',', '.'),
                    ),
                ];
            }

            $requested = isset($data['amount']) ? round((float) $data['amount'], 4) : min($remaining, $remainingMonthlyCap);

            if ($requested > ($remainingMonthlyCap + 0.0001) && ! $autoCap) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PP36_DEDUCTION_CAP_EXCEEDED',
                    'message' => sprintf(
                        'PP No. 36/2021 Pasal 65 cap exceeded: remaining monthly deduction cap is Rp %s (50%% cap Rp %s minus Rp %s already deducted). Enable auto_cap to deduct the cap and carry forward the balance.',
                        number_format($remainingMonthlyCap, 0, ',', '.'),
                        number_format($maxPp36Cap, 0, ',', '.'),
                        number_format($deductedThisMonth, 0, ',', '.'),
                    ),
                ];
            }

            $deducted = min($remaining, $remainingMonthlyCap, $requested);
            $newRemaining = max(0.0, round($remaining - $deducted, 4));
            $newDeductedTotal = round((float) $lockedClaim->deducted_amount + $deducted, 4);

            $lockedClaim->forceFill([
                'deducted_amount' => number_format($newDeductedTotal, 4, '.', ''),
                'remaining_balance' => number_format($newRemaining, 4, '.', ''),
                'status' => $newRemaining < 0.0001 ? 'FULLY_SETTLED' : 'PARTIALLY_SETTLED',
                'last_payroll_batch_id' => $payrollBatchId ?? $lockedClaim->last_payroll_batch_id,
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
                    'payroll_batch_id' => $payrollBatchId,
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
}
