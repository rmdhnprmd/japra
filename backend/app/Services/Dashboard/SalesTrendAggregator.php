<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Aggregates 14-day daily B2B + POS sales series in a branch or tenant timezone.
 */
final class SalesTrendAggregator
{
    /**
     * @return list<array{
     *   date: string,
     *   label: string,
     *   b2b_sales: float,
     *   pos_sales: float,
     *   total_sales: float,
     *   orders_count: int
     * }>
     */
    public function build14DayTrend(string $tenantId, ?string $branchId, string $timezone): array
    {
        $tz = in_array($timezone, timezone_identifiers_list(), true) ? $timezone : 'Asia/Jakarta';
        $todayLocal = now()->setTimezone($tz)->startOfDay();
        $startLocal = $todayLocal->copy()->subDays(13);
        $startUtc = $startLocal->copy()->utc();
        $endUtc = $todayLocal->copy()->endOfDay()->utc();
        $hasBranch = $branchId !== null && $branchId !== '';

        $b2bByDay = $this->aggregateChannel(
            table: 'sales_invoices',
            timestampColumn: 'created_at',
            tenantId: $tenantId,
            branchId: $hasBranch ? $branchId : null,
            tz: $tz,
            startUtc: $startUtc,
            endUtc: $endUtc,
            excludedStatuses: ['DRAFT', 'VOIDED'],
        );

        $posByDay = $this->aggregateChannel(
            table: 'pos_orders',
            timestampColumn: 'transaction_timestamp',
            tenantId: $tenantId,
            branchId: $hasBranch ? $branchId : null,
            tz: $tz,
            startUtc: $startUtc,
            endUtc: $endUtc,
            includedStatuses: ['COMMITTED', 'PAID'],
        );

        $series = [];
        for ($i = 0; $i < 14; $i++) {
            $cursor = $startLocal->copy()->addDays($i);
            $date = $cursor->format('Y-m-d');
            $b2b = round($b2bByDay[$date]['total'] ?? 0.0, 2);
            $pos = round($posByDay[$date]['total'] ?? 0.0, 2);
            $count = ($b2bByDay[$date]['cnt'] ?? 0) + ($posByDay[$date]['cnt'] ?? 0);

            $series[] = [
                'date' => $date,
                'label' => $cursor->format('j M'),
                'b2b_sales' => $b2b,
                'pos_sales' => $pos,
                'total_sales' => round($b2b + $pos, 2),
                'orders_count' => $count,
            ];
        }

        return $series;
    }

    /**
     * @param  list<string>|null  $includedStatuses
     * @param  list<string>|null  $excludedStatuses
     * @return array<string, array{total: float, cnt: int}>
     */
    private function aggregateChannel(
        string $table,
        string $timestampColumn,
        string $tenantId,
        ?string $branchId,
        string $tz,
        mixed $startUtc,
        mixed $endUtc,
        ?array $includedStatuses = null,
        ?array $excludedStatuses = null,
    ): array {
        $query = DB::table($table)
            ->where('tenant_id', $tenantId)
            ->whereBetween($timestampColumn, [$startUtc, $endUtc])
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->when($includedStatuses !== null, static fn ($q) => $q->whereIn('status', $includedStatuses))
            ->when($excludedStatuses !== null, static fn ($q) => $q->whereNotIn('status', $excludedStatuses))
            ->selectRaw(
                "TO_CHAR({$timestampColumn} AT TIME ZONE ?, 'YYYY-MM-DD') as day, COALESCE(SUM(total_amount), 0) as total, COUNT(*) as cnt",
                [$tz],
            )
            ->groupBy('day');

        $rows = [];
        foreach ($query->get() as $row) {
            $rows[(string) $row->day] = [
                'total' => (float) $row->total,
                'cnt' => (int) $row->cnt,
            ];
        }

        return $rows;
    }
}
