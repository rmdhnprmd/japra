<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Aggregates Month-To-Date (MTD) gross sales against configured monthly branch targets,
 * computing achievement percentage, remaining gap, linear end-of-month run-rate projection,
 * and per-branch / channel breakdown.
 */
final class MonthlySalesTargetAggregator
{
    /**
     * @return array{
     *   year_month: string,
     *   month_label: string,
     *   timezone: string,
     *   days_in_month: int,
     *   days_elapsed: int,
     *   days_remaining: int,
     *   expected_pace_pct: float,
     *   has_target: bool,
     *   can_edit: bool,
     *   target_amount: float,
     *   achieved_amount: float,
     *   pos_achieved_amount: float,
     *   b2b_achieved_amount: float,
     *   remaining_amount: float,
     *   achievement_pct: float,
     *   projected_amount: float,
     *   projected_pct: float,
     *   status: 'UNSET'|'ACHIEVED'|'ON_TRACK'|'AT_RISK'|'BEHIND',
     *   branches: list<array{
     *     branch_id: string,
     *     branch_code: string,
     *     branch_name: string,
     *     target_amount: float,
     *     achieved_amount: float,
     *     pos_amount: float,
     *     b2b_amount: float,
     *     achievement_pct: float
     *   }>
     * }
     */
    public function build(
        string $tenantId,
        ?string $branchId,
        string $timezone,
        bool $canEdit,
    ): array {
        $tz = $timezone !== '' ? $timezone : 'Asia/Jakarta';
        $nowLocal = now()->setTimezone($tz);
        $yearMonth = $nowLocal->format('Y-m');
        $monthLabel = $nowLocal->format('M Y');

        $daysInMonth = max(1, (int) $nowLocal->daysInMonth);
        $daysElapsed = max(1, min($daysInMonth, (int) $nowLocal->day));
        $daysRemaining = max(0, $daysInMonth - $daysElapsed);
        $expectedPacePct = round(($daysElapsed / $daysInMonth) * 100, 1);

        $monthStartUtc = $nowLocal->copy()->startOfMonth()->utc();
        $monthEndUtc = $nowLocal->copy()->endOfMonth()->utc();

        $activeBranches = DB::table('branches')
            ->where('tenant_id', $tenantId)
            ->where('status', 'ACTIVE')
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('id', $branchId))
            ->orderBy('name')
            ->get(['id', 'code', 'name']);

        $targetByBranch = [];
        $targetRows = DB::table('branch_sales_targets')
            ->where('tenant_id', $tenantId)
            ->where('year_month', $yearMonth)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->get(['branch_id', 'target_amount']);

        foreach ($targetRows as $row) {
            $targetByBranch[(string) $row->branch_id] = (float) ($row->target_amount ?? 0);
        }

        // MTD B2B invoices (non-draft, non-voided)
        $b2bByBranch = [];
        $b2bRows = DB::table('sales_invoices')
            ->where('tenant_id', $tenantId)
            ->whereNotIn('status', ['DRAFT', 'VOIDED'])
            ->whereBetween('created_at', [$monthStartUtc, $monthEndUtc])
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->groupBy('branch_id')
            ->selectRaw('branch_id, COALESCE(SUM(total_amount), 0) as total')
            ->get();

        foreach ($b2bRows as $row) {
            $b2bByBranch[(string) $row->branch_id] = (float) ($row->total ?? 0);
        }

        // MTD POS committed/paid orders
        $posByBranch = [];
        $posRows = DB::table('pos_orders')
            ->where('tenant_id', $tenantId)
            ->whereIn('status', ['COMMITTED', 'PAID'])
            ->whereBetween('transaction_timestamp', [$monthStartUtc, $monthEndUtc])
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->groupBy('branch_id')
            ->selectRaw('branch_id, COALESCE(SUM(total_amount), 0) as total')
            ->get();

        foreach ($posRows as $row) {
            $posByBranch[(string) $row->branch_id] = (float) ($row->total ?? 0);
        }

        // MTD Credit notes deducted from B2B sales
        $cnByBranch = [];
        $cnRows = DB::table('credit_notes')
            ->where('tenant_id', $tenantId)
            ->whereIn('status', ['APPROVED', 'POSTED'])
            ->whereBetween('created_at', [$monthStartUtc, $monthEndUtc])
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->groupBy('branch_id')
            ->selectRaw('branch_id, COALESCE(SUM(total_amount), 0) as total')
            ->get();

        foreach ($cnRows as $row) {
            $cnByBranch[(string) $row->branch_id] = (float) ($row->total ?? 0);
        }

        $branches = [];
        $totalTarget = 0.0;
        $totalPos = 0.0;
        $totalB2b = 0.0;
        $totalAchieved = 0.0;

        foreach ($activeBranches as $branch) {
            $bId = (string) $branch->id;
            $branchTarget = max(0.0, (float) ($targetByBranch[$bId] ?? 0.0));
            $branchPos = max(0.0, (float) ($posByBranch[$bId] ?? 0.0));
            $branchB2bNet = max(0.0, (float) ($b2bByBranch[$bId] ?? 0.0) - (float) ($cnByBranch[$bId] ?? 0.0));
            $branchAchieved = max(0.0, $branchPos + $branchB2bNet);
            $branchPct = $branchTarget > 0 ? round(($branchAchieved / $branchTarget) * 100, 1) : 0.0;

            $totalTarget += $branchTarget;
            $totalPos += $branchPos;
            $totalB2b += $branchB2bNet;
            $totalAchieved += $branchAchieved;

            $branches[] = [
                'branch_id' => $bId,
                'branch_code' => (string) $branch->code,
                'branch_name' => (string) $branch->name,
                'target_amount' => round($branchTarget, 2),
                'achieved_amount' => round($branchAchieved, 2),
                'pos_amount' => round($branchPos, 2),
                'b2b_amount' => round($branchB2bNet, 2),
                'achievement_pct' => $branchPct,
            ];
        }

        usort($branches, static function (array $a, array $b): int {
            $targetCmp = $b['target_amount'] <=> $a['target_amount'];
            if ($targetCmp !== 0) {
                return $targetCmp;
            }

            return $b['achieved_amount'] <=> $a['achieved_amount'];
        });

        $hasTarget = $totalTarget > 0.0;
        $remainingAmount = $hasTarget ? max(0.0, $totalTarget - $totalAchieved) : 0.0;
        $achievementPct = $hasTarget ? round(($totalAchieved / $totalTarget) * 100, 1) : 0.0;

        $dailyRunRate = $totalAchieved / $daysElapsed;
        $projectedAmount = round($dailyRunRate * $daysInMonth, 2);
        $projectedPct = $hasTarget ? round(($projectedAmount / $totalTarget) * 100, 1) : 0.0;

        $status = 'UNSET';
        if ($hasTarget) {
            if ($achievementPct >= 100.0) {
                $status = 'ACHIEVED';
            } elseif ($projectedPct >= 95.0) {
                $status = 'ON_TRACK';
            } elseif ($projectedPct >= 80.0) {
                $status = 'AT_RISK';
            } else {
                $status = 'BEHIND';
            }
        }

        return [
            'year_month' => $yearMonth,
            'month_label' => $monthLabel,
            'timezone' => $tz,
            'days_in_month' => $daysInMonth,
            'days_elapsed' => $daysElapsed,
            'days_remaining' => $daysRemaining,
            'expected_pace_pct' => $expectedPacePct,
            'has_target' => $hasTarget,
            'can_edit' => $canEdit,
            'target_amount' => round($totalTarget, 2),
            'achieved_amount' => round($totalAchieved, 2),
            'pos_achieved_amount' => round($totalPos, 2),
            'b2b_achieved_amount' => round($totalB2b, 2),
            'remaining_amount' => round($remainingAmount, 2),
            'achievement_pct' => $achievementPct,
            'projected_amount' => $projectedAmount,
            'projected_pct' => $projectedPct,
            'status' => $status,
            'branches' => $branches,
        ];
    }
}
