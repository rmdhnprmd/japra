<?php

declare(strict_types=1);

namespace App\Services\Rbac;

use Illuminate\Support\Facades\DB;

/**
 * Shared read helper to inspect active role counts at branch & tenant level for SoD routing (PRD 10 §B.2).
 */
final class BranchRoleDirectoryService
{
    public function countActiveRoleInBranch(string $tenantId, string $branchId, string $roleCode): int
    {
        return (int) DB::table('users')
            ->join('role_user', 'role_user.user_id', '=', 'users.id')
            ->join('roles', 'roles.id', '=', 'role_user.role_id')
            ->where('users.tenant_id', $tenantId)
            ->where('users.branch_id', $branchId)
            ->where('users.status', 'ACTIVE')
            ->where('roles.code', strtoupper($roleCode))
            ->distinct('users.id')
            ->count('users.id');
    }

    public function hasActiveAccountant(string $tenantId, string $branchId): bool
    {
        return $this->countActiveRoleInBranch($tenantId, $branchId, 'ACCOUNTANT') > 0;
    }

    public function hasActiveHr(string $tenantId, string $branchId): bool
    {
        return $this->countActiveRoleInBranch($tenantId, $branchId, 'HR_PAYROLL') > 0;
    }

    public function hasActiveHrOrAccountant(string $tenantId, string $branchId): bool
    {
        return (int) DB::table('users')
            ->join('role_user', 'role_user.user_id', '=', 'users.id')
            ->join('roles', 'roles.id', '=', 'role_user.role_id')
            ->where('users.tenant_id', $tenantId)
            ->where('users.branch_id', $branchId)
            ->where('users.status', 'ACTIVE')
            ->whereIn('roles.code', ['HR_PAYROLL', 'ACCOUNTANT'])
            ->distinct('users.id')
            ->count('users.id') > 0;
    }

    public function countActiveTenantAdmins(string $tenantId): int
    {
        return (int) DB::table('users')
            ->join('role_user', 'role_user.user_id', '=', 'users.id')
            ->join('roles', 'roles.id', '=', 'role_user.role_id')
            ->where('users.tenant_id', $tenantId)
            ->where('users.status', 'ACTIVE')
            ->whereIn('roles.code', ['TENANT_ADMIN', 'CO_ADMIN'])
            ->distinct('users.id')
            ->count('users.id');
    }
}

