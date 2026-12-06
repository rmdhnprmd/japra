<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Builds role-aware active project, upcoming milestone deadline, and weekly timesheet summaries
 * for PROJECT_STAFF and BRANCH_MANAGER dashboards (PRD 17 §4.1 & PRD 24 §3.1).
 */
final class ProjectDashboardAggregator
{
    /**
     * @return array<string, mixed>
     */
    public function build(string $tenantId, ?string $branchId, ?string $userId, string $tz): array
    {
        $todayLocal = now()->setTimezone($tz)->toDateString();
        $in7DaysLocal = now()->setTimezone($tz)->addDays(7)->toDateString();
        $weekStartLocal = now()->setTimezone($tz)->startOfWeek()->toDateString();
        $weekEndLocal = now()->setTimezone($tz)->endOfWeek()->toDateString();

        $activeStatuses = ['PROJECT_ACTIVE', 'TIMESHEET_SUBMITTED', 'MILESTONE_BILLED'];

        $activeProjectsCount = (int) DB::table('projects')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', $activeStatuses)
            ->count();

        $upcomingMilestonesCount = (int) DB::table('project_milestones as pm')
            ->join('projects as p', 'p.id', '=', 'pm.project_id')
            ->where('pm.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('pm.branch_id', $branchId))
            ->whereIn('p.status', $activeStatuses)
            ->whereNotIn('pm.status', ['APPROVED', 'INVOICED'])
            ->whereNotNull('pm.due_date')
            ->whereBetween('pm.due_date', [$todayLocal, $in7DaysLocal])
            ->count();

        $pendingTimesheetsCount = (int) DB::table('project_timesheets')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->when($userId !== null && $userId !== '', static fn ($q) => $q->where('user_id', $userId))
            ->whereIn('status', ['DRAFT', 'SUBMITTED', 'REJECTED'])
            ->count();

        $submittedTimesheetsCount = (int) DB::table('project_timesheets')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'SUBMITTED')
            ->count();

        $pendingBillingCount = (int) DB::table('project_milestones')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'BILLING_REQUESTED')
            ->count();

        $weeklyHours = DB::table('project_timesheet_entries')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->when($userId !== null && $userId !== '', static fn ($q) => $q->where('user_id', $userId))
            ->whereBetween('work_date', [$weekStartLocal, $weekEndLocal])
            ->selectRaw('
                COALESCE(SUM(CASE WHEN is_billable THEN hours ELSE 0 END), 0) AS billable_hours,
                COALESCE(SUM(CASE WHEN NOT is_billable THEN hours ELSE 0 END), 0) AS non_billable_hours
            ')
            ->first();

        $projectRows = DB::table('projects as p')
            ->leftJoin('customers as c', 'c.id', '=', 'p.customer_id')
            ->where('p.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('p.branch_id', $branchId))
            ->whereIn('p.status', $activeStatuses)
            ->orderByRaw('p.due_date ASC NULLS LAST')
            ->orderByDesc('p.created_at')
            ->limit(5)
            ->get([
                'p.id',
                'p.project_code',
                'p.name',
                'p.status',
                'p.due_date',
                'c.name as customer_name',
            ]);

        $projectIds = $projectRows->pluck('id')->all();
        $milestoneProgress = $projectIds === []
            ? collect()
            : DB::table('project_milestones')
                ->where('tenant_id', $tenantId)
                ->whereIn('project_id', $projectIds)
                ->groupBy('project_id')
                ->selectRaw('project_id, COALESCE(AVG(progress_pct), 0)::int AS avg_pct, MIN(CASE WHEN status NOT IN (\'APPROVED\', \'INVOICED\') THEN due_date ELSE NULL END) AS next_due')
                ->get()
                ->keyBy('project_id');

        return [
            'active_projects_count' => $activeProjectsCount,
            'upcoming_milestones_count' => $upcomingMilestonesCount,
            'pending_timesheets_count' => $pendingTimesheetsCount,
            'submitted_timesheets_count' => $submittedTimesheetsCount,
            'pending_billing_count' => $pendingBillingCount,
            'weekly_billable_hours' => round((float) ($weeklyHours->billable_hours ?? 0), 2),
            'weekly_non_billable_hours' => round((float) ($weeklyHours->non_billable_hours ?? 0), 2),
            'active_projects' => $projectRows->map(static function (object $p) use ($milestoneProgress): array {
                $ms = $milestoneProgress->get($p->id);

                return [
                    'id' => (string) $p->id,
                    'project_code' => (string) $p->project_code,
                    'name' => (string) $p->name,
                    'customer_name' => $p->customer_name ? (string) $p->customer_name : null,
                    'status' => (string) $p->status,
                    'avg_progress_pct' => (int) ($ms->avg_pct ?? 0),
                    'next_milestone_due_date' => $ms?->next_due ? (string) $ms->next_due : ($p->due_date ? (string) $p->due_date : null),
                ];
            })->values()->all(),
        ];
    }
}
