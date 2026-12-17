<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

return new class extends Migration
{
    /** @var list<string> */
    private const NEW_RULE_TYPES = [
        'FINANCE_JOURNAL',
        'CUSTOMER_REFUND',
        'PROJECTS_ASSETS',
    ];

    public function up(): void
    {
        $tenants = DB::table('tenants')->select('id')->get();
        $now = now();
        $isPgsql = DB::getDriverName() === 'pgsql';

        foreach ($tenants as $tenant) {
            DB::transaction(function () use ($tenant, $now, $isPgsql): void {
                if ($isPgsql) {
                    DB::statement("SELECT set_config('app.current_tenant_id', ?, true)", [(string) $tenant->id]);
                }

                $baseRule = DB::table('approval_rules')
                    ->where('tenant_id', $tenant->id)
                    ->where('transaction_type', 'PURCHASE_ORDER')
                    ->first();

                $managerLimit = $baseRule?->manager_limit ?? '10000000.0000';
                $hardCap = $baseRule?->hard_cap ?? '50000000.0000';
                $branchSla = (int) ($baseRule?->branch_sla_business_days ?? 1);
                $taSla = (int) ($baseRule?->ta_sla_business_days ?? 1);

                foreach (self::NEW_RULE_TYPES as $txType) {
                    $row = [
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'transaction_type' => $txType,
                        'manager_limit' => $managerLimit,
                        'hard_cap' => $hardCap,
                        'branch_sla_business_days' => $branchSla,
                        'ta_sla_business_days' => $taSla,
                        'updated_at' => $now,
                    ];

                    if ($isPgsql) {
                        DB::statement(
                            'INSERT INTO approval_rules (id, tenant_id, transaction_type, manager_limit, hard_cap, branch_sla_business_days, ta_sla_business_days, updated_at)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                             ON CONFLICT (tenant_id, transaction_type) DO NOTHING',
                            array_values($row),
                        );
                    } else {
                        DB::table('approval_rules')->insertOrIgnore($row);
                    }
                }
            });
        }
    }

    public function down(): void
    {
        $tenants = DB::table('tenants')->select('id')->get();
        $isPgsql = DB::getDriverName() === 'pgsql';

        foreach ($tenants as $tenant) {
            DB::transaction(function () use ($tenant, $isPgsql): void {
                if ($isPgsql) {
                    DB::statement("SELECT set_config('app.current_tenant_id', ?, true)", [(string) $tenant->id]);
                }

                DB::table('approval_rules')
                    ->where('tenant_id', $tenant->id)
                    ->whereIn('transaction_type', self::NEW_RULE_TYPES)
                    ->delete();
            });
        }
    }
};
