<?php

declare(strict_types=1);

namespace App\Actions\Warehouse;

use App\Models\Tenant;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

final class WarehouseExpiryFeedAction
{
    /**
     * @return array<string, mixed>
     */
    public function overview(Tenant $tenant, ?string $branchId = null): array
    {
        $today = now()->toDateString();
        $in30Days = now()->addDays(30)->toDateString();

        $binQuery = DB::table('warehouse_bins')
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true);
        if ($branchId) {
            $binQuery->where('branch_id', $branchId);
        }

        $batchQuery = DB::table('inventory_batches')->where('tenant_id', $tenant->id);
        if ($branchId) {
            $batchQuery->where('branch_id', $branchId);
        }

        $stats = $batchQuery->selectRaw(
            "COUNT(*) FILTER (WHERE status = 'ACTIVE' AND qty_on_hand > 0)::int AS active_batches,
             COALESCE(SUM(qty_on_hand) FILTER (WHERE status = 'ACTIVE'), 0) AS total_units_tracked,
             COUNT(*) FILTER (WHERE status = 'ACTIVE' AND qty_on_hand > 0 AND expiry_date IS NOT NULL AND expiry_date < ?)::int AS expired_batches,
             COUNT(*) FILTER (WHERE status = 'ACTIVE' AND qty_on_hand > 0 AND expiry_date IS NOT NULL AND expiry_date >= ? AND expiry_date <= ?)::int AS expiring_soon_30d,
             COUNT(*) FILTER (WHERE status = 'QUARANTINE' AND qty_on_hand > 0)::int AS quarantined_batches",
            [$today, $today, $in30Days],
        )->first();

        return [
            'active_bins' => (int) $binQuery->count(),
            'active_batches' => (int) ($stats->active_batches ?? 0),
            'total_units_tracked' => number_format((float) ($stats->total_units_tracked ?? 0), 4, '.', ''),
            'expired_batches' => (int) ($stats->expired_batches ?? 0),
            'expiring_soon_30d' => (int) ($stats->expiring_soon_30d ?? 0),
            'quarantined_batches' => (int) ($stats->quarantined_batches ?? 0),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function expiryAlerts(Tenant $tenant, ?string $branchId = null, int $daysThreshold = 90): array
    {
        $cutoff = now()->addDays(max(1, min(365, $daysThreshold)))->toDateString();
        $today = Carbon::today();

        $query = DB::table('inventory_batches as b')
            ->join('products as p', 'p.id', '=', 'b.product_id')
            ->join('branches as br', 'br.id', '=', 'b.branch_id')
            ->leftJoin('warehouse_bins as bin', 'bin.id', '=', 'b.bin_id')
            ->where('b.tenant_id', $tenant->id)
            ->whereIn('b.status', ['ACTIVE', 'QUARANTINE'])
            ->where('b.qty_on_hand', '>', 0)
            ->whereNotNull('b.expiry_date')
            ->where('b.expiry_date', '<=', $cutoff)
            ->orderBy('b.expiry_date', 'asc');

        if ($branchId !== null && $branchId !== '') {
            $query->where('b.branch_id', $branchId);
        }

        return $query->limit(200)->select([
            'b.id',
            'b.branch_id',
            'br.name as branch_name',
            'b.product_id',
            'p.sku as product_sku',
            'p.name as product_name',
            'b.bin_id',
            'bin.bin_code',
            'b.batch_number',
            'b.expiry_date',
            'b.qty_on_hand',
            'b.status',
        ])->get()->map(static function (object $row) use ($today): array {
            $expiry = Carbon::parse((string) $row->expiry_date)->startOfDay();
            $daysRemaining = (int) $today->diffInDays($expiry, false);
            $severity = $daysRemaining < 0
                ? 'EXPIRED'
                : ($daysRemaining <= 30 ? 'CRITICAL_30D' : 'WARNING');

            return [
                ...(array) $row,
                'days_remaining' => $daysRemaining,
                'severity' => $severity,
            ];
        })->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listMovements(Tenant $tenant, ?string $batchId = null, ?string $branchId = null): array
    {
        $query = DB::table('inventory_batch_movements as m')
            ->join('inventory_batches as b', 'b.id', '=', 'm.batch_id')
            ->join('products as p', 'p.id', '=', 'm.product_id')
            ->leftJoin('warehouse_bins as fb', 'fb.id', '=', 'm.from_bin_id')
            ->leftJoin('warehouse_bins as tb', 'tb.id', '=', 'm.to_bin_id')
            ->where('m.tenant_id', $tenant->id)
            ->orderBy('m.created_at', 'desc')
            ->orderBy('m.id', 'desc');

        if ($batchId !== null && $batchId !== '') {
            $query->where('m.batch_id', $batchId);
        }
        if ($branchId !== null && $branchId !== '') {
            $query->where('m.branch_id', $branchId);
        }

        return $query->limit(100)->select([
            'm.id',
            'm.branch_id',
            'm.batch_id',
            'b.batch_number',
            'p.sku as product_sku',
            'p.name as product_name',
            'm.movement_type',
            'm.allocation_strategy',
            'fb.bin_code as from_bin_code',
            'tb.bin_code as to_bin_code',
            'm.qty_delta',
            'm.balance_after',
            'm.reference_type',
            'm.notes',
            'm.created_at',
        ])->get()->map(static fn (object $r): array => (array) $r)->all();
    }
}
