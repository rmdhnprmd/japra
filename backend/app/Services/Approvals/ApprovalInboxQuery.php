<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Collection;

/**
 * Unifies Approval Inbox tab scoping, filtering, search, pagination, and badge counting
 * so list queries and counters never drift out of sync (PRD 03 §6.3 & PRD 16 §4.1).
 */
final class ApprovalInboxQuery
{
    public function __construct(
        private readonly ApprovalInboxScopeBuilder $scopeBuilder,
        private readonly ApprovalInboxFilterSortBuilder $filterSortBuilder,
        private readonly ApprovalInboxCountQuery $countQuery,
        private readonly OffsetPaginator $paginator,
    ) {}

    public function canViewBranchApprovals(User $actor, bool $isTa, ?DeputyAssignment $deputy): bool
    {
        return $this->scopeBuilder->canViewBranchApprovals($actor, $isTa, $deputy);
    }

    /**
     * @return array{
     *   tab: string,
     *   items: Collection<int, ApprovalItem>,
     *   pagination: array{
     *     current_page: int,
     *     per_page: int,
     *     total: int,
     *     last_page: int,
     *     from: int|null,
     *     to: int|null,
     *     has_more: bool
     *   }
     * }
     */
    public function fetchTabItems(
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        string $tab,
        string $requestedBranchId = '',
        ?PageRequest $pageRequest = null,
        string $filter = 'ALL',
        string $search = '',
        string $sort = '',
        string $dir = '',
        string $dateFrom = '',
        string $dateTo = '',
    ): array {
        $query = $this->scopeBuilder->baseQuery($tenant->id)
            ->with(['branch:id,name,code,timezone', 'maker:id,full_name,email,avatar_data_url', 'decider:id,full_name,email']);

        $normalizedTab = $this->scopeBuilder->applyTabScope($query, $tab, $actor, $isTa, $deputy, $requestedBranchId);
        $this->scopeBuilder->applySearch($query, $search);
        $this->scopeBuilder->applyDateRange($query, $normalizedTab, $tenant, $dateFrom, $dateTo);
        $this->filterSortBuilder->applyFilter($query, $filter, $tenant, $actor, $isTa, $deputy);
        $this->filterSortBuilder->applySort($query, $normalizedTab, $sort, $dir);

        $paginator = $this->paginator->paginate($query, $pageRequest ?? new PageRequest);

        return [
            'tab' => $normalizedTab,
            'items' => new Collection($paginator->items()),
            'pagination' => $this->paginator->formatMeta($paginator),
        ];
    }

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
        return $this->countQuery->filterCounts(
            $tenant,
            $actor,
            $isTa,
            $deputy,
            $tab,
            $requestedBranchId,
            $search,
            $dateFrom,
            $dateTo,
        );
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
        return $this->countQuery->tabCounts(
            $tenant,
            $actor,
            $isTa,
            $deputy,
            $isBm,
            $requestedBranchId,
        );
    }
}
