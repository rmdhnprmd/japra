<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class SalesTargetService
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{year_month: string, targets: list<array{branch_id: string, branch_code: string, branch_name: string, target_amount: float, notes: ?string, updated_at: ?string}>}
     */
    public function listForMonth(Tenant $tenant, string $yearMonth): array
    {
        $rows = DB::table('branches as b')
            ->leftJoin('branch_sales_targets as bst', static function ($join) use ($yearMonth): void {
                $join->on('bst.branch_id', '=', 'b.id')
                    ->on('bst.tenant_id', '=', 'b.tenant_id')
                    ->where('bst.year_month', '=', $yearMonth);
            })
            ->where('b.tenant_id', $tenant->id)
            ->where('b.status', 'ACTIVE')
            ->orderBy('b.name')
            ->select([
                'b.id as branch_id',
                'b.code as branch_code',
                'b.name as branch_name',
                'bst.target_amount',
                'bst.notes',
                'bst.updated_at',
            ])
            ->get()
            ->map(static fn (object $row): array => [
                'branch_id' => (string) $row->branch_id,
                'branch_code' => (string) $row->branch_code,
                'branch_name' => (string) $row->branch_name,
                'target_amount' => round((float) ($row->target_amount ?? 0), 2),
                'notes' => $row->notes !== null ? (string) $row->notes : null,
                'updated_at' => $row->updated_at !== null ? (string) $row->updated_at : null,
            ])
            ->all();

        return [
            'year_month' => $yearMonth,
            'targets' => $rows,
        ];
    }

    /**
     * @param  list<array{branch_id: string, target_amount: float|int|string, notes?: ?string}>  $targets
     * @return array{year_month: string, updated_count: int}
     */
    public function upsertForMonth(
        Tenant $tenant,
        User $actor,
        string $yearMonth,
        array $targets,
        ?string $ipAddress = null,
    ): array {
        $requestedBranchIds = array_values(array_unique(array_column($targets, 'branch_id')));

        $validBranchIds = DB::table('branches')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->whereIn('id', $requestedBranchIds)
            ->pluck('id')
            ->map(static fn (mixed $id): string => (string) $id)
            ->all();

        $validSet = array_flip($validBranchIds);

        foreach ($requestedBranchIds as $branchId) {
            if (! isset($validSet[$branchId])) {
                throw ValidationException::withMessages([
                    'targets' => ['One or more branches do not exist or are inactive in this workspace.'],
                ]);
            }
        }

        $now = now();

        DB::transaction(function () use ($tenant, $actor, $yearMonth, $targets, $requestedBranchIds, $now, $ipAddress): void {
            $existingTargets = DB::table('branch_sales_targets')
                ->where('tenant_id', $tenant->id)
                ->where('year_month', $yearMonth)
                ->whereIn('branch_id', $requestedBranchIds)
                ->get(['branch_id', 'target_amount'])
                ->keyBy(static fn (object $row): string => (string) $row->branch_id);

            $upsertRows = [];
            $changes = [];

            foreach ($targets as $item) {
                $branchId = (string) $item['branch_id'];
                $amount = round((float) $item['target_amount'], 4);
                $notes = isset($item['notes']) && trim((string) $item['notes']) !== ''
                    ? trim((string) $item['notes'])
                    : null;

                $existing = $existingTargets->get($branchId);
                $beforeAmount = $existing !== null ? round((float) $existing->target_amount, 2) : null;

                $upsertRows[] = [
                    'id' => (string) Str::uuid7(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branchId,
                    'year_month' => $yearMonth,
                    'target_amount' => $amount,
                    'notes' => $notes,
                    'updated_by' => $actor->id,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];

                $changes[] = [
                    'branch_id' => $branchId,
                    'before_target_amount' => $beforeAmount,
                    'after_target_amount' => round($amount, 2),
                ];
            }

            DB::table('branch_sales_targets')->upsert(
                $upsertRows,
                ['tenant_id', 'branch_id', 'year_month'],
                ['target_amount', 'notes', 'updated_by', 'updated_at'],
            );

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: count($changes) === 1 ? $changes[0]['branch_id'] : null,
                actorId: $actor->id,
                eventType: 'SALES_TARGETS_UPDATED',
                targetType: 'branch_sales_target',
                targetId: null,
                auditMetadata: [
                    'year_month' => $yearMonth,
                    'updated_count' => count($upsertRows),
                    'changes' => $changes,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'year_month' => $yearMonth,
            'updated_count' => count($targets),
        ];
    }
}
