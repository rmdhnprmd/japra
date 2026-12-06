<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Str;

/**
 * Computes consolidated PostgreSQL COUNT(*) FILTER (WHERE ...) aggregates for
 * Approval Inbox tab badges and filter pills (O-02).
 */
final class ApprovalInboxCountQuery
{
    /** @var list<string> */
    private const STATUS_FILTER_TABS = ['my_submissions', 'history'];

    public function __construct(
        private readonly ApprovalInboxScopeBuilder $scopeBuilder,
        private readonly ApprovalInboxFilterSortBuilder $filterSortBuilder,
    ) {}

    /**
     * @return array<string, int>
     */
    public function filterCounts(
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        string $tab,
        string $requestedBranchId = '',
        string $search = '',
        string $dateFrom = '',
        string $dateTo = '',
    ): array {
        $probe = $this->scopeBuilder->baseQuery($tenant->id);
        $normalizedTab = $this->scopeBuilder->applyTabScope($probe, $tab, $actor, $isTa, $deputy, $requestedBranchId);
        $this->scopeBuilder->applySearch($probe, $search);
        $this->scopeBuilder->applyDateRange($probe, $normalizedTab, $tenant, $dateFrom, $dateTo);

        if (in_array($normalizedTab, self::STATUS_FILTER_TABS, true)) {
            $row = $probe->selectRaw(
                "COUNT(*) AS cnt_all,
                 COUNT(*) FILTER (WHERE status = 'PENDING') AS cnt_pending,
                 COUNT(*) FILTER (WHERE status = 'ESCALATED') AS cnt_escalated,
                 COUNT(*) FILTER (WHERE status = 'REQUEST_CHANGES') AS cnt_request_changes,
                 COUNT(*) FILTER (WHERE status = 'APPROVED') AS cnt_approved,
                 COUNT(*) FILTER (WHERE status = 'REJECTED') AS cnt_rejected"
            )->first();

            return [
                'ALL' => (int) ($row?->cnt_all ?? 0),
                'PENDING' => (int) ($row?->cnt_pending ?? 0),
                'ESCALATED' => (int) ($row?->cnt_escalated ?? 0),
                'REQUEST_CHANGES' => (int) ($row?->cnt_request_changes ?? 0),
                'APPROVED' => (int) ($row?->cnt_approved ?? 0),
                'REJECTED' => (int) ($row?->cnt_rejected ?? 0),
            ];
        }

        $selects = [
            'COUNT(*) AS cnt_all',
            "COUNT(*) FILTER (WHERE status IN ('PENDING', 'ESCALATED') AND sla_paused_at IS NULL AND sla_due_at IS NOT NULL AND sla_due_at < ?) AS cnt_overdue",
        ];
        $bindings = [now()];

        $bulkCondition = $this->filterSortBuilder->buildBulkEligibleCondition($tenant, $actor, $isTa, $deputy);
        if ($bulkCondition !== null) {
            $selects[] = "COUNT(*) FILTER (WHERE {$bulkCondition['sql']}) AS cnt_bulk_eligible";
            $bindings = [...$bindings, ...$bulkCondition['bindings']];
        } else {
            $selects[] = '0 AS cnt_bulk_eligible';
        }

        $selects[] = 'COUNT(*) FILTER (WHERE tier_level = 1) AS cnt_tier_1';
        $selects[] = 'COUNT(*) FILTER (WHERE tier_level = 2) AS cnt_tier_2';

        $row = $probe->selectRaw(implode(', ', $selects), $bindings)->first();

        return [
            'ALL' => (int) ($row?->cnt_all ?? 0),
            'OVERDUE' => (int) ($row?->cnt_overdue ?? 0),
            'BULK_ELIGIBLE' => (int) ($row?->cnt_bulk_eligible ?? 0),
            'TIER_1' => (int) ($row?->cnt_tier_1 ?? 0),
            'TIER_2' => (int) ($row?->cnt_tier_2 ?? 0),
        ];
    }

    /**
     * @return array{needs_my_decision: int, payroll_final: int, pending: int, escalated: int, my_submissions: int}
     */
    public function tabCounts(
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        bool $isBm,
        string $requestedBranchId = '',
    ): array {
        $selects = [];
        $bindings = [];

        if ($isTa || $deputy !== null) {
            $cond = "tier_level = 2 AND status IN ('PENDING', 'ESCALATED') AND is_payroll_final = false";
            if ($deputy !== null) {
                $cond .= ' AND maker_user_id <> ?';
                $bindings[] = $actor->id;
                if ($actor->branch_id !== null) {
                    $cond .= ' AND branch_id <> ?';
                    $bindings[] = $actor->branch_id;
                }
            }
            $selects[] = "COUNT(*) FILTER (WHERE {$cond}) AS needs_my_decision";
        } else {
            $selects[] = '0 AS needs_my_decision';
        }

        if ($isTa) {
            $selects[] = "COUNT(*) FILTER (WHERE is_payroll_final = true AND status IN ('PENDING', 'ESCALATED')) AS payroll_final";
        } elseif ($deputy !== null && $deputy->grant_payroll_final) {
            $selects[] = "COUNT(*) FILTER (WHERE is_payroll_final = true AND status IN ('PENDING', 'ESCALATED') AND payroll_sub_batch = 'REGULAR' AND maker_user_id <> ?) AS payroll_final";
            $bindings[] = $actor->id;
        } else {
            $selects[] = '0 AS payroll_final';
        }

        $canViewBranchQueue = $isTa
            || $isBm
            || ($deputy === null && $this->scopeBuilder->canViewBranchApprovals($actor, $isTa, $deputy));

        if ($canViewBranchQueue) {
            $branchClause = '';
            $branchParam = null;
            if ($isTa && $requestedBranchId !== '' && Str::isUuid($requestedBranchId)) {
                $branchClause = ' AND branch_id = ?';
                $branchParam = $requestedBranchId;
            } elseif (! $isTa && $actor->branch_id !== null) {
                $branchClause = ' AND branch_id = ?';
                $branchParam = $actor->branch_id;
            }

            $selects[] = "COUNT(*) FILTER (WHERE tier_level = 1 AND status = 'PENDING'{$branchClause}) AS pending";
            if ($branchParam !== null) {
                $bindings[] = $branchParam;
            }

            $selects[] = "COUNT(*) FILTER (WHERE tier_level = 2 AND status IN ('PENDING', 'ESCALATED'){$branchClause}) AS escalated";
            if ($branchParam !== null) {
                $bindings[] = $branchParam;
            }
        } else {
            $selects[] = '0 AS pending';
            $selects[] = '0 AS escalated';
        }

        $selects[] = "COUNT(*) FILTER (WHERE maker_user_id = ? AND status IN ('PENDING', 'ESCALATED', 'REQUEST_CHANGES')) AS my_submissions";
        $bindings[] = $actor->id;

        $row = $this->scopeBuilder->baseQuery($tenant->id)
            ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
            ->selectRaw(implode(', ', $selects), $bindings)
            ->first();

        return [
            'needs_my_decision' => (int) ($row?->needs_my_decision ?? 0),
            'payroll_final' => (int) ($row?->payroll_final ?? 0),
            'pending' => (int) ($row?->pending ?? 0),
            'escalated' => (int) ($row?->escalated ?? 0),
            'my_submissions' => (int) ($row?->my_submissions ?? 0),
        ];
    }
}
