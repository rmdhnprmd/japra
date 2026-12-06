<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Aggregates the last 4 weeks (28 days) of POS transactions into a 7x14 (Mon–Sun x 08:00–21:59)
 * hourly traffic heatmap in the branch or tenant timezone.
 */
final class PosTrafficHeatmapAggregator
{
    public const WINDOW_WEEKS = 4;

    public const START_HOUR = 8;

    public const END_HOUR = 21;

    private const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    /**
     * @return array{
     *   timezone: string,
     *   window_weeks: int,
     *   start_hour: int,
     *   end_hour: int,
     *   total_transactions: int,
     *   max_cell_count: int,
     *   peak: array{
     *     day_index: int,
     *     day_label: string,
     *     hour: int,
     *     hour_range: string,
     *     count: int,
     *     revenue: float
     *   }|null,
     *   cells: list<array{
     *     day_index: int,
     *     hour: int,
     *     count: int,
     *     revenue: float
     *   }>
     * }
     */
    public function build4WeekHeatmap(string $tenantId, ?string $branchId, string $timezone): array
    {
        $tz = in_array($timezone, timezone_identifiers_list(), true) ? $timezone : 'Asia/Jakarta';
        $todayLocal = now()->setTimezone($tz)->startOfDay();
        $startLocal = $todayLocal->copy()->subDays((self::WINDOW_WEEKS * 7) - 1);
        $startUtc = $startLocal->copy()->utc();
        $endUtc = $todayLocal->copy()->endOfDay()->utc();
        $hasBranch = $branchId !== null && $branchId !== '';

        $rows = DB::table('pos_orders')
            ->where('tenant_id', $tenantId)
            ->when($hasBranch, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['COMMITTED', 'PAID'])
            ->whereBetween('transaction_timestamp', [$startUtc, $endUtc])
            ->selectRaw(
                'EXTRACT(ISODOW FROM transaction_timestamp AT TIME ZONE ?)::int AS iso_dow, '
                .'EXTRACT(HOUR FROM transaction_timestamp AT TIME ZONE ?)::int AS hour_of_day, '
                .'COUNT(*)::int AS tx_count, '
                .'COALESCE(SUM(total_amount), 0) AS revenue',
                [$tz, $tz],
            )
            ->groupByRaw('iso_dow, hour_of_day')
            ->get();

        /** @var array<string, array{count: int, revenue: float}> $matrix */
        $matrix = [];
        $totalTransactions = 0;

        foreach ($rows as $row) {
            $dayIndex = ((int) $row->iso_dow) - 1; // 0=Mon .. 6=Sun
            $hour = (int) $row->hour_of_day;
            $count = (int) $row->tx_count;
            $revenue = round((float) $row->revenue, 2);

            if ($dayIndex < 0 || $dayIndex > 6) {
                continue;
            }
            if ($hour < self::START_HOUR || $hour > self::END_HOUR) {
                continue;
            }

            $key = "{$dayIndex}:{$hour}";
            $matrix[$key] = [
                'count' => $count,
                'revenue' => $revenue,
            ];
            $totalTransactions += $count;
        }

        $cells = [];
        $maxCount = 0;
        $peak = null;

        for ($dayIndex = 0; $dayIndex < 7; $dayIndex++) {
            for ($hour = self::START_HOUR; $hour <= self::END_HOUR; $hour++) {
                $bucket = $matrix["{$dayIndex}:{$hour}"] ?? ['count' => 0, 'revenue' => 0.0];
                $count = $bucket['count'];
                $revenue = $bucket['revenue'];

                $cells[] = [
                    'day_index' => $dayIndex,
                    'hour' => $hour,
                    'count' => $count,
                    'revenue' => $revenue,
                ];

                if ($count > $maxCount || ($count > 0 && $count === $maxCount && $peak !== null && $revenue > $peak['revenue'])) {
                    $maxCount = $count;
                    $nextHour = str_pad((string) ($hour + 1), 2, '0', STR_PAD_LEFT);
                    $curHour = str_pad((string) $hour, 2, '0', STR_PAD_LEFT);
                    $peak = [
                        'day_index' => $dayIndex,
                        'day_label' => self::DAY_LABELS[$dayIndex],
                        'hour' => $hour,
                        'hour_range' => "{$curHour}–{$nextHour}",
                        'count' => $count,
                        'revenue' => $revenue,
                    ];
                }
            }
        }

        return [
            'timezone' => $tz,
            'window_weeks' => self::WINDOW_WEEKS,
            'start_hour' => self::START_HOUR,
            'end_hour' => self::END_HOUR,
            'total_transactions' => $totalTransactions,
            'max_cell_count' => $maxCount,
            'peak' => $peak,
            'cells' => $cells,
        ];
    }
}
