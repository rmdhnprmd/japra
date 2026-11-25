<?php

declare(strict_types=1);

namespace App\Services\Auth;

use App\Models\Permission;
use App\Models\Role;
use App\Services\Rbac\PermissionCatalog;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Canonical built-in tenant roles seeded on tenant creation (PRD 01 & PRD 14).
 */
final class BuiltInRoles
{
    /** @var array<string, string> */
    public const DEFINITIONS = [
        'TENANT_ADMIN' => 'Tenant Admin',
        'CO_ADMIN' => 'Co-Admin',
        'BRANCH_MANAGER' => 'Branch Manager',
        'ACCOUNTANT' => 'Branch Accountant',
        'PURCHASING' => 'Purchasing Staff',
        'WAREHOUSE_STAFF' => 'Warehouse Staff',
        'HR_PAYROLL' => 'HR & Payroll',
        'SALES_STAFF' => 'Sales Staff',
        'PROJECT_STAFF' => 'Project Staff',
        'CASHIER' => 'POS Cashier',
    ];

    /** @var list<string> */
    public const BRANCH_BUILT_IN_CODES = [
        'BRANCH_MANAGER',
        'ACCOUNTANT',
        'PURCHASING',
        'WAREHOUSE_STAFF',
        'HR_PAYROLL',
        'SALES_STAFF',
        'PROJECT_STAFF',
        'CASHIER',
    ];

    /** @var list<string> */
    public const NON_EMAIL_ELIGIBLE_ROLES = [
        'CASHIER',
        'WAREHOUSE_STAFF',
    ];

    /**
     * Seeds all canonical built-in roles & their default permission bindings for a tenant
     * inside the active tenant-scoped transaction.
     *
     * @return array<string, string> Map of role code => UUID
     */
    public static function seedForTenant(string $tenantId): array
    {
        $roleIds = [];
        $permissionMap = Permission::on('pgsql_write')
            ->pluck('id', 'code')
            ->all();

        foreach (self::DEFINITIONS as $code => $name) {
            $existing = Role::on('pgsql_write')
                ->where('tenant_id', $tenantId)
                ->where('code', $code)
                ->first();

            if ($existing !== null) {
                $roleId = $existing->id;
            } else {
                $roleId = Uuid::v7()->toRfc4122();
                Role::on('pgsql_write')->create([
                    'id' => $roleId,
                    'tenant_id' => $tenantId,
                    'code' => $code,
                    'name' => $name,
                    'is_built_in' => true,
                    'base_built_in_code' => $code,
                ]);
            }

            $roleIds[$code] = $roleId;

            if ($permissionMap !== []) {
                $defaultCodes = PermissionCatalog::defaultPermissionsForRole($code);
                $rows = [];
                foreach ($defaultCodes as $permCode) {
                    if (isset($permissionMap[$permCode])) {
                        $rows[] = [
                            'role_id' => $roleId,
                            'permission_id' => $permissionMap[$permCode],
                        ];
                    }
                }

                if ($rows !== []) {
                    DB::connection('pgsql_write')
                        ->table('role_permission')
                        ->insertOrIgnore($rows);
                }
            }
        }

        return $roleIds;
    }
}
