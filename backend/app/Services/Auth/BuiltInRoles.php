<?php

declare(strict_types=1);

namespace App\Services\Auth;

use App\Models\Role;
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
    public const NON_EMAIL_ELIGIBLE_ROLES = [
        'CASHIER',
        'WAREHOUSE_STAFF',
    ];

    /**
     * Seeds all canonical built-in roles for a tenant inside the active tenant-scoped transaction.
     *
     * @return array<string, string> Map of role code => UUID
     */
    public static function seedForTenant(string $tenantId): array
    {
        $roleIds = [];

        foreach (self::DEFINITIONS as $code => $name) {
            $existing = Role::on('pgsql_write')
                ->where('tenant_id', $tenantId)
                ->where('code', $code)
                ->first();

            if ($existing !== null) {
                $roleIds[$code] = $existing->id;

                continue;
            }

            $roleId = Uuid::v7()->toRfc4122();
            Role::on('pgsql_write')->create([
                'id' => $roleId,
                'tenant_id' => $tenantId,
                'code' => $code,
                'name' => $name,
                'is_built_in' => true,
                'base_built_in_code' => $code,
            ]);

            $roleIds[$code] = $roleId;
        }

        return $roleIds;
    }
}

