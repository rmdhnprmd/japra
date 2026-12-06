<?php

declare(strict_types=1);

namespace App\Http\Controllers\Approvals;

use App\Actions\Approvals\BulkApproveAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Approvals\ApprovalDecisionRequest;
use App\Http\Requests\Approvals\BulkApproveRequest;
use App\Http\Requests\Approvals\ResubmitApprovalRequest;
use App\Http\Requests\Approvals\SubmitApprovalRequest;
use App\Models\ApprovalItem;
use App\Services\Approvals\ApprovalAccessPolicy;
use App\Services\Approvals\ApprovalInboxQuery;
use App\Services\Approvals\ApprovalItemPresenter;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Shared\Pagination\PageRequest;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Sprint 2B Multi-Tier Approval Inbox API (PRD 03 §6.3, PRD 16 §4.1, PRD 17 §5). */
#[RequiresPrimaryRead]
class ApprovalController extends Controller
{
    public function __construct(
        private readonly ApprovalWorkflowService $workflow,
        private readonly ApprovalInboxQuery $inboxQuery,
        private readonly ApprovalAccessPolicy $accessPolicy,
        private readonly ApprovalItemPresenter $presenter,
        private readonly BulkApproveAction $bulkApproveAction,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        ['is_ta' => $isTa, 'deputy' => $deputy, 'is_bm' => $isBm, 'default_tab' => $defaultTab] = $this->accessPolicy->resolveActorContext($actor);
        $p = $this->accessPolicy->parseIndexParams($request, $defaultTab);

        if ($this->accessPolicy->isBranchScopeMismatch($actor, $isTa, $deputy, $p['branch_id'])) {
            return $this->sodEngine->blockResponse($this->sodEngine->branchContextMismatch($actor->branch_id, $p['branch_id']), Response::HTTP_FORBIDDEN, $actor, 'approval_inbox', null, $request->ip());
        }

        $counts = $this->inboxQuery->tabCounts($tenant, $actor, $isTa, $deputy, $isBm, $p['branch_id']);
        $fetched = $this->inboxQuery->fetchTabItems($tenant, $actor, $isTa, $deputy, $p['tab'], $p['branch_id'], PageRequest::fromRequest($request), $p['filter'], $p['search'], $p['sort'], $p['dir'], $p['date_from'], $p['date_to']);
        $filterCounts = $this->inboxQuery->filterCounts($tenant, $actor, $isTa, $deputy, $fetched['tab'], $p['branch_id'], $p['search'], $p['date_from'], $p['date_to']);

        return response()->json($this->presenter->presentIndex($request, $tenant, $actor, $isTa, $deputy, $counts, $fetched, $filterCounts));
    }

    public function show(Request $request, string $approvalId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        ['is_ta' => $isTa, 'deputy' => $deputy] = $this->accessPolicy->resolveActorContext($actor);
        $item = $this->accessPolicy->findVisibleItem($tenant, $actor, $approvalId, $isTa, $deputy);

        if ($item === null) {
            return response()->json(['error' => 'APPROVAL_NOT_FOUND', 'message' => 'Approval item not found or outside your branch scope.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json($this->presenter->presentShow($request, $item, $tenant, $actor, $isTa, $deputy));
    }

    public function submit(SubmitApprovalRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();
        $branch = $this->accessPolicy->resolveSubmissionBranch($tenant, $actor, $validated);

        if ($branch === null) {
            return response()->json(['error' => 'BRANCH_REQUIRED', 'message' => 'An active branch is required to submit an approval item.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $result = $this->workflow->submit($tenant, $actor, $branch, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->sodEngine->blockResponse($result['block'], $result['status'], $actor, 'approval_item', null, $request->ip());
        }

        return response()->json(['item' => $this->presenter->presentOne($request, $result['item'], $tenant, $actor, $actor->isTenantAdmin(), null)], Response::HTTP_CREATED);
    }

    public function approve(ApprovalDecisionRequest $request, string $approvalId): JsonResponse
    {
        return $this->handleDecision($request, $approvalId, 'APPROVE');
    }

    public function reject(ApprovalDecisionRequest $request, string $approvalId): JsonResponse
    {
        return $this->handleDecision($request, $approvalId, 'REJECT');
    }

    public function requestChanges(ApprovalDecisionRequest $request, string $approvalId): JsonResponse
    {
        return $this->handleDecision($request, $approvalId, 'REQUEST_CHANGES');
    }

    public function resubmit(ResubmitApprovalRequest $request, string $approvalId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $item = ApprovalItem::query()->where('tenant_id', $tenant->id)->findOrFail($approvalId);
        $result = $this->workflow->resubmit($tenant, $actor, $item, $request->validated(), $request->ip());

        if (! $result['ok']) {
            return response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        }

        return response()->json(['item' => $this->presenter->presentOne($request, $result['item'], $tenant, $actor, $actor->isTenantAdmin(), null)]);
    }

    public function bulkApprove(BulkApproveRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        if ($tenant->status === 'SUSPENDED_READ_ONLY') {
            return $this->sodEngine->blockResponse($this->sodEngine->subscriptionReadOnly($actor, $tenant), Response::HTTP_FORBIDDEN, $actor, 'approval_bulk', null, $request->ip());
        }

        $validated = $request->validated();

        return response()->json($this->bulkApproveAction->execute($tenant, $actor, $validated['items'], (string) ($validated['decision_notes'] ?? 'Bulk approved'), $request->ip()));
    }

    private function handleDecision(ApprovalDecisionRequest $request, string $approvalId, string $decision): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $item = ApprovalItem::query()->where('tenant_id', $tenant->id)->findOrFail($approvalId);
        $result = $this->workflow->decide($tenant, $actor, $item, $decision, $request->validated(), $request->ip());

        if (! $result['ok']) {
            if (isset($result['block'])) {
                return $this->sodEngine->blockResponse($result['block'], $result['status'], $actor, 'approval_item', $item->id, $request->ip());
            }

            return response()->json(['error' => $result['error'] ?? 'APPROVAL_DECISION_FAILED', 'message' => $result['message'] ?? 'Unable to process approval decision.'], $result['status']);
        }

        ['is_ta' => $isTa, 'deputy' => $deputy] = $this->accessPolicy->resolveActorContext($actor);

        return response()->json(['item' => $this->presenter->presentOne($request, $result['item'], $tenant, $actor, $isTa, $deputy), 'escalated' => (bool) ($result['escalated'] ?? false)]);
    }
}
