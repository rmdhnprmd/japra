<?php

declare(strict_types=1);

namespace App\Http\Resources\Finance;

use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\Branch;

final class AccountingPeriodResource
{
    /**
     * @return array<string, mixed>
     */
    public static function indexPayload(string $tenantId, ?Branch $branch): array
    {
        $periods = AccountingPeriod::query()
            ->with('branch:id,code,name')
            ->where('tenant_id', $tenantId)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('period_year_month')
            ->limit(60)
            ->get();

        return [
            'data' => $periods->map(static fn (AccountingPeriod $p): array => self::format($p))->values()->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function format(AccountingPeriod $p): array
    {
        return [
            'id' => $p->id,
            'branch_id' => $p->branch_id,
            'branch_name' => $p->branch?->name,
            'period_year_month' => $p->period_year_month,
            'status' => $p->status,
            'reopen_count' => (int) $p->reopen_count,
            'reopen_window_ends_at' => $p->reopen_window_ends_at?->toIso8601String(),
            'reopen_reason' => $p->reopen_reason,
            'compliance_clearance_status' => $p->compliance_clearance_status,
            'compliance_clearance_notes' => $p->compliance_clearance_notes,
            'locked_at' => $p->locked_at?->toIso8601String(),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $preLockGuards
     * @param  array<string, mixed>  $trace
     * @param  list<array<string, mixed>>  $auditTimeline
     * @return array<string, mixed>
     */
    public static function formatDetail(
        AccountingPeriod $p,
        array $preLockGuards,
        ?ApprovalItem $activeApproval,
        array $trace,
        array $auditTimeline = [],
    ): array {
        return array_merge(self::format($p), [
            'branch_code' => $p->branch?->code,
            'locked_by_name' => $p->locker?->full_name,
            'reopen_requested_by_name' => $p->reopenRequester?->full_name,
            'reopen_requested_at' => $p->reopen_requested_at?->toIso8601String(),
            'compliance_decided_by_name' => $p->complianceDecider?->full_name,
            'compliance_decided_at' => $p->compliance_decided_at?->toIso8601String(),
            'pre_lock_guards' => $preLockGuards,
            'active_approval' => $activeApproval instanceof ApprovalItem ? [
                'id' => $activeApproval->id,
                'subject_type' => $activeApproval->subject_type,
                'status' => $activeApproval->status,
                'tier_level' => (int) $activeApproval->tier_level,
            ] : null,
            'trace' => $trace,
            'audit_timeline' => $auditTimeline,
        ]);
    }
}
