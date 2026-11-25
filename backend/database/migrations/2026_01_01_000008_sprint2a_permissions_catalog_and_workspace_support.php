<?php

declare(strict_types=1);

use App\Services\Rbac\PermissionCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            throw new RuntimeException('JapraERP Sprint 2A migration requires PostgreSQL 16+.');
        }

        // 1. Seed canonical global permissions catalog (9 SoD Task Markers — PRD 07 & PRD 14)
        $definitions = PermissionCatalog::definitions();
        foreach ($definitions as $definition) {
            DB::table('permissions')->insertOrIgnore([
                'id' => Uuid::v7()->toRfc4122(),
                'code' => $definition['code'],
                'module' => $definition['module'],
                'task_marker' => $definition['task_marker'],
            ]);
        }

        // 2. Backfill default role_permission rows for any existing built-in roles across tenants
        $permissionIdsByCode = DB::table('permissions')->pluck('id', 'code')->all();
        $existingBuiltInRoles = DB::table('roles')
            ->where('is_built_in', true)
            ->select(['id', 'code'])
            ->get();

        foreach ($existingBuiltInRoles as $role) {
            $codes = PermissionCatalog::defaultPermissionsForRole((string) $role->code);
            $pivotRows = [];
            foreach ($codes as $code) {
                if (isset($permissionIdsByCode[$code])) {
                    $pivotRows[] = [
                        'role_id' => $role->id,
                        'permission_id' => $permissionIdsByCode[$code],
                    ];
                }
            }

            if ($pivotRows !== []) {
                DB::table('role_permission')->insertOrIgnore($pivotRows);
            }
        }

        // 3. Performance index for active Deputy Approver resolution in WorkspaceContext
        DB::unprepared(<<<'SQL'
CREATE INDEX IF NOT EXISTS idx_deputy_assignments_active
    ON deputy_assignments (tenant_id, deputy_user_id, status, starts_at, ends_at);
SQL);
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared('DROP INDEX IF EXISTS idx_deputy_assignments_active;');
    }
};

