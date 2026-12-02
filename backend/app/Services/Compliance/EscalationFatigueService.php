<?php

declare(strict_types=1);

namespace App\Services\Compliance;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Gate 2 Escalation Volume Guard (PRD 09 §Gate 2):
 * Detects Tenant Admin approval fatigue when daily escalated approval items exceed
 * 15 items/day for 3 consecutive business days (excluding weekends & system/tenant holidays).
 */
final class EscalationFatigueService
{
    public const DAILY_THRESHOLD = 15;

    public const CONSECUTIVE_DAYS_REQUIRED = 3;

    /**
     * @return array{
     *     triggered: bool,
     *     threshold_per_day: int,
     *     consecutive_business_days_required: int,
     *     daily_counts: list<array{date: string, escalated_count: int, exceeds_threshold: bool}>,
     *     recommendation: string|null
     * }
     */
    public function evaluate(string $tenantId, ?CarbonImmutable $referenceDate = null): array
    {
        $today = ($referenceDate ?? CarbonImmutable::now())->startOfDay();
        $windowStart = $today->subDays(21);

        $systemHolidays = DB::table('system_holidays')
            ->whereBetween('holiday_date', [$windowStart->toDateString(), $today->toDateString()])
            ->pluck('holiday_date')
            ->map(static fn ($d): string => substr((string) $d, 0, 10))
            ->all();

        $tenantHolidays = DB::table('tenant_holidays')
            ->where('tenant_id', $tenantId)
            ->whereBetween('holiday_date', [$windowStart->toDateString(), $today->toDateString()])
            ->pluck('holiday_date')
            ->map(static fn ($d): string => substr((string) $d, 0, 10))
            ->all();

        $holidaySet = array_flip(array_merge($systemHolidays, $tenantHolidays));

        $businessDays = [];
        $cursor = $today;
        while (count($businessDays) < self::CONSECUTIVE_DAYS_REQUIRED) {
            $dateStr = $cursor->toDateString();
            if (! $cursor->isWeekend() && ! isset($holidaySet[$dateStr])) {
                $businessDays[] = $dateStr;
            }
            $cursor = $cursor->subDay();
        }

        $businessDays = array_reverse($businessDays);

        $rows = DB::table('approval_items')
            ->where('tenant_id', $tenantId)
            ->where(static function ($q): void {
                $q->where('tier_level', '>=', 2)
                    ->orWhere('status', 'ESCALATED');
            })
            ->where('created_at', '>=', $businessDays[0].' 00:00:00')
            ->where('created_at', '<=', end($businessDays).' 23:59:59')
            ->selectRaw('DATE(created_at) AS day, COUNT(*) AS cnt')
            ->groupByRaw('DATE(created_at)')
            ->get();

        $countMap = [];
        foreach ($rows as $row) {
            $countMap[substr((string) $row->day, 0, 10)] = (int) $row->cnt;
        }

        $dailyCounts = [];
        $allExceeded = true;
        foreach ($businessDays as $day) {
            $count = $countMap[$day] ?? 0;
            $exceeds = $count > self::DAILY_THRESHOLD;
            if (! $exceeds) {
                $allExceeded = false;
            }
            $dailyCounts[] = [
                'date' => $day,
                'escalated_count' => $count,
                'exceeds_threshold' => $exceeds,
            ];
        }

        return [
            'triggered' => $allExceeded,
            'threshold_per_day' => self::DAILY_THRESHOLD,
            'consecutive_business_days_required' => self::CONSECUTIVE_DAYS_REQUIRED,
            'daily_counts' => $dailyCounts,
            'recommendation' => $allExceeded
                ? 'Tenant Admin escalation volume exceeded 15 items/day for 3 consecutive business days. Review approval thresholds or assign a Deputy.'
                : null,
        ];
    }
}
