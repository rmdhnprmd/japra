<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Data\StructuredBlockPayload;
use App\Enums\SecurityErrorCode;
use App\Models\DeputyAssignment;
use App\Models\Employee;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Enforces HR salary visibility redaction, executive/owner auto-split classification,
 * and PAYROLL_SELF_ACTION_BLOCKED guards (PRD 05 §6.7.4, PRD 17 §7, PRD 18 §2.2, PRD 23 §1).
 */
final class HrAccessService
{
    /** @var list<string> */
    private const EXECUTIVE_ROLE_CODES = ['BRANCH_MANAGER', 'ACCOUNTANT', 'HR_PAYROLL'];

    /** @var list<string> */
    private const OWNER_ROLE_CODES = ['TENANT_ADMIN', 'CO_ADMIN'];

    public function resolveBatchScope(Employee $employee): string
    {
        if ($employee->user_id !== null) {
            $roleCodes = $this->userRoleCodes($employee->tenant_id, $employee->user_id);

            if (array_intersect($roleCodes, self::OWNER_ROLE_CODES) !== []) {
                return 'OWNER_PAYROLL';
            }

            if (array_intersect($roleCodes, self::EXECUTIVE_ROLE_CODES) !== [] || $this->isActiveDeputy($employee->tenant_id, $employee->user_id)) {
                return 'EXECUTIVE_OFFICER';
            }
        }

        return $employee->is_executive ? 'EXECUTIVE_OFFICER' : 'REGULAR_STAFF';
    }

    public function isExecutiveOrOwner(Employee $employee): bool
    {
        return $this->resolveBatchScope($employee) !== 'REGULAR_STAFF';
    }

    public function canViewSalaryFor(User $actor, Employee $employee, ?DeputyAssignment $deputy = null): bool
    {
        $actor->loadMissing('roles');

        if ($actor->isTenantAdmin()) {
            return true;
        }

        // Branch Manager is strictly blocked from viewing base salaries (PRD 17 §7)
        if ($actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('HR_PAYROLL') && ! $actor->hasRole('ACCOUNTANT')) {
            if ($deputy === null || ! $deputy->grant_payroll_final) {
                return false;
            }
        }

        // Ungranted Deputy cannot access payroll/compensation data (PRD 02 §5.2)
        if ($deputy !== null && ! $deputy->grant_payroll_final) {
            return false;
        }

        // Self salary is hidden from HR/Accountant/Deputy (PRD 23 §1)
        if ($employee->user_id !== null && $employee->user_id === $actor->id) {
            return false;
        }

        // Executive & Owner salaries are strictly hidden from all non-TA roles
        if ($this->isExecutiveOrOwner($employee)) {
            return false;
        }

        return $actor->hasRole('HR_PAYROLL')
            || $actor->hasRole('ACCOUNTANT')
            || ($deputy !== null && $deputy->grant_payroll_final);
    }

    public function canMutateSalaryFor(User $actor, ?Employee $employee = null): bool
    {
        $actor->loadMissing('roles');

        if ($actor->isTenantAdmin()) {
            return true;
        }

        // Branch Manager cannot configure base compensation
        if ($actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('HR_PAYROLL')) {
            return false;
        }

        if (! $actor->hasRole('HR_PAYROLL')) {
            return false;
        }

        if ($employee !== null) {
            if ($employee->user_id === $actor->id) {
                return false;
            }

            if ($this->isExecutiveOrOwner($employee)) {
                return false;
            }
        }

        return true;
    }

    public function payrollSelfActionBlocked(string $message, array $metadata = []): StructuredBlockPayload
    {
        return new StructuredBlockPayload(
            ruleCode: SecurityErrorCode::PAYROLL_SELF_ACTION_BLOCKED,
            responseCategory: 'BLOCK',
            i18nKey: 'security.error.payroll_self_action_blocked',
            userMessage: $message,
            nextStepActor: 'TENANT_ADMIN',
            auditMetadata: $metadata,
        );
    }

    /**
     * @return list<string>
     */
    private function userRoleCodes(string $tenantId, string $userId): array
    {
        return DB::table('role_user')
            ->join('roles', 'roles.id', '=', 'role_user.role_id')
            ->where('role_user.tenant_id', $tenantId)
            ->where('role_user.user_id', $userId)
            ->pluck('roles.code')
            ->map(static fn (mixed $c): string => strtoupper((string) $c))
            ->values()
            ->all();
    }

    private function isActiveDeputy(string $tenantId, string $userId): bool
    {
        return DB::table('deputy_assignments')
            ->where('tenant_id', $tenantId)
            ->where('deputy_user_id', $userId)
            ->where('status', 'ACTIVE')
            ->where('starts_at', '<=', now())
            ->where('ends_at', '>=', now())
            ->exists();
    }
}
