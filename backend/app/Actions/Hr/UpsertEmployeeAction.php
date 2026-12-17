<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Employee;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Hr\HrAccessService;
use App\Services\Hr\TaxVaultService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Creates or updates an Employee profile while enforcing Branch Manager & non-TA
 * salary privacy and encrypted tax vault storage (PRD 17 §7, PRD 23 §3.2).
 */
final class UpsertEmployeeAction
{
    public function __construct(
        private readonly HrAccessService $hrAccess,
        private readonly TaxVaultService $taxVault,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, employee: Employee}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(
        Tenant $tenant,
        ?Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $linkedUser = null;
        if (! empty($data['user_id'])) {
            $linkedUser = User::query()
                ->where('tenant_id', $tenant->id)
                ->with('roles')
                ->find($data['user_id']);

            if (! $linkedUser instanceof User) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'USER_NOT_FOUND', 'message' => 'Linked workspace user was not found.'];
            }

            if (Employee::query()->where('tenant_id', $tenant->id)->where('user_id', $linkedUser->id)->exists()) {
                return ['ok' => false, 'status' => Response::HTTP_CONFLICT, 'error' => 'EMPLOYEE_USER_ALREADY_LINKED', 'message' => 'This user is already linked to an employee profile.'];
            }
        }

        $targetIsExecOrOwner = (bool) ($data['is_executive'] ?? false);
        if ($linkedUser instanceof User) {
            if ($linkedUser->isTenantAdmin() || $linkedUser->hasRole('BRANCH_MANAGER') || $linkedUser->hasRole('ACCOUNTANT') || $linkedUser->hasRole('HR_PAYROLL')) {
                $targetIsExecOrOwner = true;
            }
        }

        $salaryProvided = (array_key_exists('monthly_base_salary', $data) && $data['monthly_base_salary'] !== null)
            || (array_key_exists('fixed_allowance_amount', $data) && $data['fixed_allowance_amount'] !== null);
        if ($salaryProvided) {
            if (! $this->hrAccess->canMutateSalaryFor($actor)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->hrAccess->payrollSelfActionBlocked(
                        'Your role is strictly prohibited from setting or viewing employee base salary.',
                        ['actor_id' => $actor->id, 'action' => 'employee_salary_create'],
                    ),
                ];
            }

            if (! $actor->isTenantAdmin() && ($targetIsExecOrOwner || ($linkedUser !== null && $linkedUser->id === $actor->id))) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->hrAccess->payrollSelfActionBlocked(
                        'HR Staff cannot set or view salary for themselves, Branch Managers, Accountants, or Tenant Admins.',
                        ['actor_id' => $actor->id, 'linked_user_id' => $linkedUser?->id],
                    ),
                ];
            }
        }

        $empCode = trim((string) ($data['employee_code'] ?? ''));
        if ($empCode === '') {
            $empCode = $this->numberGenerator->next($tenant->id, 'employees', 'employee_code', 'EMP');
        } elseif (Employee::query()->where('tenant_id', $tenant->id)->where('employee_code', $empCode)->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_CONFLICT, 'error' => 'DUPLICATE_EMPLOYEE_CODE', 'message' => "Employee code [{$empCode}] already exists."];
        }

        $employeeId = Uuid::v7()->toRfc4122();
        $employee = DB::transaction(function () use (
            $tenant,
            $branch,
            $actor,
            $linkedUser,
            $data,
            $empCode,
            $employeeId,
            $targetIsExecOrOwner,
            $salaryProvided,
            $ipAddress,
        ): Employee {
            $vaultRef = $this->taxVault->storeEmployeeTaxIdentity(
                $tenant->id,
                $employeeId,
                $data['nik'] ?? null,
                $data['npwp'] ?? null,
            );

            $emp = Employee::create([
                'id' => $employeeId,
                'tenant_id' => $tenant->id,
                'branch_id' => $branch?->id ?? $linkedUser?->branch_id,
                'user_id' => $linkedUser?->id,
                'employee_code' => $empCode,
                'full_name' => trim((string) ($data['full_name'] ?? $linkedUser?->full_name ?? 'Employee')),
                'contact_email' => $data['contact_email'] ?? $linkedUser?->email,
                'phone_number' => $data['phone_number'] ?? $linkedUser?->phone_number,
                'employment_type' => strtoupper((string) ($data['employment_type'] ?? 'PERMANENT')),
                'position_title' => $data['position_title'] ?? null,
                'department' => $data['department'] ?? null,
                'ptkp_status' => strtoupper((string) ($data['ptkp_status'] ?? 'TK/0')),
                'bank_code' => $data['bank_code'] ?? null,
                'bank_account_number' => $data['bank_account_number'] ?? null,
                'bank_account_holder' => $data['bank_account_holder'] ?? null,
                'monthly_base_salary' => isset($data['monthly_base_salary']) ? number_format((float) $data['monthly_base_salary'], 4, '.', '') : '0.0000',
                'fixed_allowance_amount' => isset($data['fixed_allowance_amount']) ? number_format((float) $data['fixed_allowance_amount'], 4, '.', '') : '0.0000',
                'bpjs_kes_number' => $data['bpjs_kes_number'] ?? null,
                'bpjs_tk_number' => $data['bpjs_tk_number'] ?? null,
                'is_executive' => $targetIsExecOrOwner,
                'tax_id_vault_ref' => $vaultRef,
                'nik_masked' => $this->taxVault->maskValue($data['nik'] ?? null),
                'npwp_masked' => $this->taxVault->maskValue($data['npwp'] ?? null),
                'joined_at' => $data['joined_at'] ?? now()->toDateString(),
                'resigned_at' => $data['resigned_at'] ?? null,
                'birth_date' => $data['birth_date'] ?? null,
                'annual_leave_quota' => (int) ($data['annual_leave_quota'] ?? 12),
                'annual_leave_used' => 0,
                'status' => 'ACTIVE',
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $emp->branch_id,
                actorId: $actor->id,
                eventType: 'EMPLOYEE_CREATED',
                targetType: 'employee',
                targetId: $emp->id,
                auditMetadata: [
                    'employee_code' => $emp->employee_code,
                    'is_executive' => $emp->is_executive,
                    'has_tax_vault' => $vaultRef !== null,
                ],
                ipAddress: $ipAddress,
            );

            return $emp;
        });

        return ['ok' => true, 'employee' => $employee->fresh(['branch', 'user'])];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, employee: Employee}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(
        Tenant $tenant,
        User $actor,
        Employee $employee,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if (! $actor->isTenantAdmin() && $actor->branch_id !== $employee->branch_id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'BRANCH_CONTEXT_MISMATCH',
                'message' => 'Cannot update employee outside your assigned branch.',
            ];
        }

        $salaryUpdateProvided = (array_key_exists('monthly_base_salary', $data) && $data['monthly_base_salary'] !== null)
            || (array_key_exists('fixed_allowance_amount', $data) && $data['fixed_allowance_amount'] !== null);
        if ($salaryUpdateProvided) {
            if (! $this->hrAccess->canMutateSalaryFor($actor, $employee)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->hrAccess->payrollSelfActionBlocked(
                        'You are not authorized to modify base salary for this employee.',
                        ['actor_id' => $actor->id, 'employee_id' => $employee->id],
                    ),
                ];
            }
        }

        DB::transaction(function () use ($tenant, $actor, $employee, $data, $ipAddress): void {
            $updates = [];
            foreach (['full_name', 'contact_email', 'phone_number', 'position_title', 'department', 'bank_code', 'bank_account_number', 'bank_account_holder', 'bpjs_kes_number', 'bpjs_tk_number', 'joined_at', 'resigned_at', 'birth_date'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $data[$field];
                }
            }
            if (isset($data['employment_type'])) {
                $updates['employment_type'] = strtoupper((string) $data['employment_type']);
            }
            if (isset($data['ptkp_status'])) {
                $updates['ptkp_status'] = strtoupper((string) $data['ptkp_status']);
            }
            if (isset($data['status'])) {
                $updates['status'] = strtoupper((string) $data['status']);
            }
            if (isset($data['annual_leave_quota'])) {
                $updates['annual_leave_quota'] = (int) $data['annual_leave_quota'];
            }
            if (array_key_exists('is_executive', $data) && $actor->isTenantAdmin()) {
                $updates['is_executive'] = (bool) $data['is_executive'];
            }
            if (array_key_exists('monthly_base_salary', $data) && $data['monthly_base_salary'] !== null) {
                $updates['monthly_base_salary'] = number_format((float) $data['monthly_base_salary'], 4, '.', '');
            }
            if (array_key_exists('fixed_allowance_amount', $data) && $data['fixed_allowance_amount'] !== null) {
                $updates['fixed_allowance_amount'] = number_format((float) $data['fixed_allowance_amount'], 4, '.', '');
            }

            if (! empty($data['nik']) || ! empty($data['npwp'])) {
                $vaultRef = $this->taxVault->storeEmployeeTaxIdentity(
                    $tenant->id,
                    $employee->id,
                    $data['nik'] ?? null,
                    $data['npwp'] ?? null,
                );
                if ($vaultRef !== null) {
                    $updates['tax_id_vault_ref'] = $vaultRef;
                }
                if (! empty($data['nik'])) {
                    $updates['nik_masked'] = $this->taxVault->maskValue((string) $data['nik']);
                }
                if (! empty($data['npwp'])) {
                    $updates['npwp_masked'] = $this->taxVault->maskValue((string) $data['npwp']);
                }
            }

            if ($updates !== []) {
                $employee->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $employee->branch_id,
                actorId: $actor->id,
                eventType: 'EMPLOYEE_UPDATED',
                targetType: 'employee',
                targetId: $employee->id,
                auditMetadata: ['updated_fields' => array_keys($updates)],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'employee' => $employee->fresh(['branch', 'user'])];
    }
}
