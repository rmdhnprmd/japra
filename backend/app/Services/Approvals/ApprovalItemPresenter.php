<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Http\Resources\Approvals\ApprovalItemResource;
use App\Models\ApprovalItem;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;

/**
 * Serializes ApprovalItem models and Approval Inbox payloads with batched
 * subject-detail resolution and per-request rule caching (R-03).
 */
final class ApprovalItemPresenter
{
    public function __construct(
        private readonly ApprovalWorkflowService $workflow,
        private readonly ApprovalSubjectDetailsResolver $subjectDetailsResolver,
        private readonly ApprovalDocumentTraceService $traceService,
    ) {}

    /**
     * @param  array<string, int>  $counts
     * @param  array{tab: string, items: Collection<int, ApprovalItem>, pagination: array<string, mixed>}  $fetched
     * @param  array<string, int>  $filterCounts
     * @return array<string, mixed>
     */
    public function presentIndex(
        Request $request,
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        array $counts,
        array $fetched,
        array $filterCounts,
    ): array {
        return [
            'tab' => $fetched['tab'],
            'counts' => $counts,
            'filter_counts' => $filterCounts,
            'pagination' => $fetched['pagination'],
            'subscription_read_only' => $tenant->status === 'SUSPENDED_READ_ONLY',
            'can_access_payroll_final' => $isTa || ($deputy !== null && $deputy->grant_payroll_final),
            'is_deputy' => $deputy !== null,
            'items' => $this->presentCollection($request, $fetched['items'], $tenant, $actor, $isTa, $deputy),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function presentShow(
        Request $request,
        ApprovalItem $item,
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
    ): array {
        $presented = $this->presentOne($request, $item, $tenant, $actor, $isTa, $deputy);
        $hasSourceDocument = ($presented['subject_details']['kind'] ?? 'GENERIC') !== 'GENERIC';

        return [
            'item' => $presented,
            'subscription_read_only' => $tenant->status === 'SUSPENDED_READ_ONLY',
            'is_deputy' => $deputy !== null,
            'trace' => $this->traceService->forApprovalItem($item, $hasSourceDocument),
        ];
    }

    /**
     * @param  ?array<string, mixed>  $subjectDetails
     * @return array<string, mixed>
     */
    public function presentOne(
        Request $request,
        ApprovalItem $item,
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        ?float $managerLimit = null,
        ?array $subjectDetails = null,
    ): array {
        $resolvedLimit = $managerLimit ?? $this->resolveManagerLimit($tenant->id, $item->subject_type);

        if ($subjectDetails === null) {
            $resolved = $this->subjectDetailsResolver->resolveMany($tenant->id, collect([$item]));
            $subjectDetails = $resolved[$item->id] ?? null;
        }

        return (new ApprovalItemResource(
            resource: $item,
            tenant: $tenant,
            actor: $actor,
            isTa: $isTa,
            deputy: $deputy,
            bulkCheck: $this->workflow->evaluateBulkEligibility($item, $resolvedLimit),
            subjectDetails: $subjectDetails,
        ))->resolve($request);
    }

    /**
     * @param  Collection<int, ApprovalItem>  $items
     * @return list<array<string, mixed>>
     */
    public function presentCollection(
        Request $request,
        Collection $items,
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
    ): array {
        $detailsMap = $this->subjectDetailsResolver->resolveMany($tenant->id, $items);
        $ruleCache = [];

        return $items->map(function (ApprovalItem $item) use (
            $request,
            $tenant,
            $actor,
            $isTa,
            $deputy,
            $detailsMap,
            &$ruleCache,
        ): array {
            if (! array_key_exists($item->subject_type, $ruleCache)) {
                $ruleCache[$item->subject_type] = $this->resolveManagerLimit($tenant->id, $item->subject_type);
            }

            return $this->presentOne(
                request: $request,
                item: $item,
                tenant: $tenant,
                actor: $actor,
                isTa: $isTa,
                deputy: $deputy,
                managerLimit: $ruleCache[$item->subject_type],
                subjectDetails: $detailsMap[$item->id] ?? null,
            );
        })->values()->all();
    }

    private function resolveManagerLimit(string $tenantId, string $subjectType): float
    {
        $rule = $this->workflow->resolveRule($tenantId, $subjectType);

        return $rule !== null
            ? (float) $rule->manager_limit
            : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
    }
}
