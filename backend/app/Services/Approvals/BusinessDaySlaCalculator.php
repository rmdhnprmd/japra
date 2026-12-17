<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\Tenant;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Computes approval SLA due timestamps in tenant business days respecting
 * work_calendars, tenant_holidays, system_holidays, and branch/tenant timezone (PRD 03 §6.3 item 5).
 */
final class BusinessDaySlaCalculator
{
    public function addBusinessDays(
        Tenant $tenant,
        int $businessDays,
        string $timezone,
        ?Carbon $from = null,
    ): Carbon {
        $daysToAdd = max(1, $businessDays);
        $tz = $timezone !== '' ? $timezone : ($tenant->default_timezone ?: 'Asia/Jakarta');

        $cursor = ($from ? $from->copy() : now())->setTimezone($tz);
        $workingDays = $this->resolveWorkingDays($tenant->id);
        $holidays = $this->resolveHolidays($tenant->id, $cursor->copy()->subDay(), $cursor->copy()->addDays(45));

        $added = 0;
        $guard = 0;
        while ($added < $daysToAdd && $guard < 90) {
            $cursor->addDay();
            $guard++;

            $isoDow = (int) $cursor->dayOfWeekIso;
            $dateStr = $cursor->toDateString();

            if (in_array($isoDow, $workingDays, true) && ! isset($holidays[$dateStr])) {
                $added++;
            }
        }

        return $cursor->utc();
    }

    /**
     * Computes SLA warning (75% elapsed or 4 hours before due, whichever comes earlier)
     * and breach (= due) timestamps in UTC.
     *
     * @return array{sla_warning_at: Carbon, sla_breach_at: Carbon}
     */
    public function computeSlaThresholds(Carbon $startedAt, Carbon $dueAt): array
    {
        $startUtc = $startedAt->copy()->utc();
        $dueUtc = $dueAt->copy()->utc();

        if ($dueUtc->lte($startUtc)) {
            return [
                'sla_warning_at' => $startUtc->copy(),
                'sla_breach_at' => $dueUtc,
            ];
        }

        $totalSeconds = max(60, (int) $startUtc->diffInSeconds($dueUtc, false));
        $warningAt75 = $startUtc->copy()->addSeconds((int) floor($totalSeconds * 0.75));
        $warningAt4h = $dueUtc->copy()->subHours(4);

        $warningAt = $warningAt75->lte($warningAt4h) ? $warningAt75 : $warningAt4h;
        if ($warningAt->lt($startUtc)) {
            $warningAt = $startUtc->copy();
        }

        return [
            'sla_warning_at' => $warningAt,
            'sla_breach_at' => $dueUtc,
        ];
    }

    /**
     * Returns the last N working dates (YYYY-MM-DD) in tenant timezone ending today (for Gate 2 escalation telemetry).
     *
     * @return list<string>
     */
    public function recentBusinessDates(Tenant $tenant, int $count = 3): array
    {
        $tz = $tenant->default_timezone ?: 'Asia/Jakarta';
        $cursor = now()->setTimezone($tz)->startOfDay();
        $workingDays = $this->resolveWorkingDays($tenant->id);
        $holidays = $this->resolveHolidays($tenant->id, $cursor->copy()->subDays(30), $cursor->copy()->addDay());

        $dates = [];
        $guard = 0;
        while (count($dates) < $count && $guard < 45) {
            $isoDow = (int) $cursor->dayOfWeekIso;
            $dateStr = $cursor->toDateString();

            if (in_array($isoDow, $workingDays, true) && ! isset($holidays[$dateStr])) {
                $dates[] = $dateStr;
            }

            $cursor->subDay();
            $guard++;
        }

        return array_reverse($dates);
    }

    /**
     * @return list<int>
     */
    private function resolveWorkingDays(string $tenantId): array
    {
        $row = DB::table('work_calendars')
            ->where('tenant_id', $tenantId)
            ->first(['working_days']);

        if ($row === null || empty($row->working_days)) {
            return [1, 2, 3, 4, 5];
        }

        $raw = trim((string) $row->working_days, '{}');
        if ($raw === '') {
            return [1, 2, 3, 4, 5];
        }

        $parsed = array_values(array_filter(
            array_map(static fn (string $part): int => (int) trim($part), explode(',', $raw)),
            static fn (int $d): bool => $d >= 1 && $d <= 7,
        ));

        return $parsed !== [] ? $parsed : [1, 2, 3, 4, 5];
    }

    /**
     * @return array<string, true>
     */
    private function resolveHolidays(string $tenantId, Carbon $start, Carbon $end): array
    {
        $startStr = $start->toDateString();
        $endStr = $end->toDateString();

        $system = DB::table('system_holidays')
            ->whereBetween('holiday_date', [$startStr, $endStr])
            ->pluck('holiday_date')
            ->all();

        $tenant = DB::table('tenant_holidays')
            ->where('tenant_id', $tenantId)
            ->whereBetween('holiday_date', [$startStr, $endStr])
            ->pluck('holiday_date')
            ->all();

        $set = [];
        foreach (array_merge($system, $tenant) as $date) {
            $set[(string) $date] = true;
        }

        return $set;
    }
}
