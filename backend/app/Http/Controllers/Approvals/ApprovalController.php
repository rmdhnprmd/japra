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
use App\Http\Resources\Approvals\ApprovalItemResource;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalDocumentTraceService;
use App\Services\Approvals\ApprovalInboxQuery;
use App\Services\Approvals\ApprovalSubjectDetailsResolver;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sprint 2B Multi-Tier Approval Inbox API (PRD 03 §6.3, PRD 16 §4.1, PRD 17 §5).
 * Annotated with #[RequiresPrimaryRead] so every read/write executes on PostgreSQL Primary (pgsql_write) with zero lag.
 */
#[RequiresPrimaryRead]
class ApprovalController extends Controller
{
    public function __construct(
        private readonly ApprovalWorkflowService $workflow,
        private readonly ApprovalInboxQuery $inboxQuery,
        private readonly BulkApproveAction $bulkApproveAction,
        private readonly SodRuleEngine $sodEngine,
        private readonly ApprovalSubjectDetailsResolver $subjectDetailsResolver,
        private readonly ApprovalDocumentTraceService $traceService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $this->workflow->activeDeputyFor($actor) : null;
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');

        $defaultTab = ($isTa || $deputy !== null)
            ? 'needs_my_decision'
            : ($isBm ? 'pending' : 'my_submissions');

        $tab = strtolower(trim((string) $request->query('tab', $defaultTab)));
        $requestedBranchId = trim((string) $request->query('branch_id', ''));

        // Enforce single-branch scope for non-TA, non-Deputy branch users on branch tabs
        if (! $isTa && $deputy === null && $requestedBranchId !== '' && $actor->branch_id !== null && $requestedBranchId !== $actor->branch_id) {
            return $this->sodEngine->blockResponse(
                payload: $this->sodEngine->branchContextMismatch($actor->branch_id, $requestedBranchId),
                httpStatus: Response::HTTP_FORBIDDEN,
                actor: $actor,
                targetType: 'approval_inbox',
                targetId: null,
                ipAddress: $request->ip(),
            );
        }

        $counts = $this->inboxQuery->tabCounts($tenant, $actor, $isTa, $deputy, $isBm, $requestedBranchId);
        $fetched = $this->inboxQuery->fetchTabItems($tenant, $actor, $isTa, $deputy, $tab, $requestedBranchId);
        $detailsMap = $this->subjectDetailsResolver->resolveMany($tenant->id, $fetched['items']);

        $ruleCache = [];
        $formatted = $fetched['items']->map(function (ApprovalItem $item) use ($request, $tenant, $actor, $isTa, $deputy, $detailsMap, &$ruleCache): array {
            if (! array_key_exists($item->subject_type, $ruleCache)) {
                $rule = $this->workflow->resolveRule($tenant->id, $item->subject_type);
                $ruleCache[$item->subject_type] = $rule !== null
                    ? (float) $rule->manager_limit
                    : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
            }

            return $this->serializeItem(
                $request,
                $item,
                $tenant,
                $actor,
                $isTa,
                $deputy !== null,
                $ruleCache[$item->subject_type],
                $detailsMap[$item->id] ?? null,
            );
        })->values()->all();

        return response()->json([
            'tab' => $fetched['tab'],
            'counts' => $counts,
            'subscription_read_only' => $tenant->status === 'SUSPENDED_READ_ONLY',
            'can_access_payroll_final' => $isTa || ($deputy !== null && $deputy->grant_payroll_final),
            'is_deputy' => $deputy !== null,
            'items' => $formatted,
        ]);
    }

    public function show(Request $request, string $approvalId): JsonResponse
    {
        if (! Str::isUuid($approvalId)) {
            return response()->json([
                'error' => 'APPROVAL_NOT_FOUND',
                'message' => 'Approval item not found.',
            ], Response::HTTP_NOT_FOUND);
        }

        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $this->workflow->activeDeputyFor($actor) : null;

        $item = ApprovalItem::query()
            ->with(['branch:id,name,code,timezone', 'maker:id,full_name,email', 'decider:id,full_name,email'])
            ->where('tenant_id', $tenant->id)
            ->find($approvalId);

        if (! $item instanceof ApprovalItem || ! $this->canViewApprovalItem($item, $actor, $isTa, $deputy)) {
            return response()->json([
                'error' => 'APPROVAL_NOT_FOUND',
                'message' => 'Approval item not found or outside your branch scope.',
            ], Response::HTTP_NOT_FOUND);
        }

        $rule = $this->workflow->resolveRule($tenant->id, $item->subject_type);
        $managerLimit = $rule !== null
            ? (float) $rule->manager_limit
            : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        return response()->json([
            'item' => $this->serializeItem(
                $request,
                $item,
                $tenant,
                $actor,
                $isTa,
                $deputy !== null,
                $managerLimit,
            ),
            'subscription_read_only' => $tenant->status === 'SUSPENDED_READ_ONLY',
            'is_deputy' => $deputy !== null,
            'trace' => $this->traceService->forApprovalItem($item),
        ]);
    }

    private function canViewApprovalItem(
        ApprovalItem $item,
        User $actor,
        bool $isTa,
        ?\App\Models\DeputyAssignment $deputy,
    ): bool {
        if ($isTa || $item->maker_user_id === $actor->id) {
            return true;
        }

        if ($item->is_payroll_final) {
            return $deputy !== null
                && $deputy->grant_payroll_final
                && $item->payroll_sub_batch === 'REGULAR';
        }

        if ($deputy !== null) {
            return true;
        }

        return $actor->branch_id === null || $item->branch_id === $actor->branch_id;
    }

    public function submit(SubmitApprovalRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();

        $branchId = ! empty($validated['branch_id'])
            ? (string) $validated['branch_id']
            : (string) ($actor->branch_id ?? '');

        if ($branchId === '') {
            $firstBranch = Branch::query()
                ->where('tenant_id', $tenant->id)
                ->where('status', 'ACTIVE')
                ->orderBy('created_at')
                ->first();
            if (! $firstBranch instanceof Branch) {
                return response()->json([
                    'error' => 'BRANCH_REQUIRED',
                    'message' => 'An active branch is required to submit an approval item.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            $branch = $firstBranch;
        } else {
            /** @var Branch $branch */
            $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($branchId);
        }

        $result = $this->workflow->submit($tenant, $actor, $branch, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->sodEngine->blockResponse(
                payload: $result['block'],
                httpStatus: $result['status'],
                actor: $actor,
                targetType: 'approval_item',
                targetId: null,
                ipAddress: $request->ip(),
            );
        }

        $item = $result['item'];
        $rule = $this->workflow->resolveRule($tenant->id, $item->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        return response()->json([
            'item' => $this->serializeItem($request, $item, $tenant, $actor, $actor->isTenantAdmin(), false, $managerLimit),
        ], Response::HTTP_CREATED);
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

        /** @var ApprovalItem $item */
        $item = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($approvalId);

        $result = $this->workflow->resubmit($tenant, $actor, $item, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return response()->json([
                'error' => $result['error'],
                'message' => $result['message'],
            ], $result['status']);
        }

        $updated = $result['item'];
        $rule = $this->workflow->resolveRule($tenant->id, $updated->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        return response()->json([
            'item' => $this->serializeItem($request, $updated, $tenant, $actor, $actor->isTenantAdmin(), false, $managerLimit),
        ]);
    }

    public function bulkApprove(BulkApproveRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        if ($tenant->status === 'SUSPENDED_READ_ONLY') {
            return $this->sodEngine->blockResponse(
                payload: $this->sodEngine->subscriptionReadOnly($actor, $tenant),
                httpStatus: Response::HTTP_FORBIDDEN,
                actor: $actor,
                targetType: 'approval_bulk',
                targetId: null,
                ipAddress: $request->ip(),
            );
        }

        $validated = $request->validated();

        return response()->json($this->bulkApproveAction->execute(
            tenant: $tenant,
            actor: $actor,
            entries: $validated['items'],
            decisionNotes: (string) ($validated['decision_notes'] ?? 'Bulk approved'),
            ipAddress: $request->ip(),
        ));
    }

    private function handleDecision(ApprovalDecisionRequest $request, string $approvalId, string $decision): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        /** @var ApprovalItem $item */
        $item = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($approvalId);

        $result = $this->workflow->decide($tenant, $actor, $item, $decision, $request->validated(), $request->ip());

        if (! $result['ok']) {
            if (isset($result['block'])) {
                return $this->sodEngine->blockResponse(
                    payload: $result['block'],
                    httpStatus: $result['status'],
                    actor: $actor,
                    targetType: 'approval_item',
                    targetId: $item->id,
                    ipAddress: $request->ip(),
                );
            }

            return response()->json([
                'error' => $result['error'] ?? 'APPROVAL_DECISION_FAILED',
                'message' => $result['message'] ?? 'Unable to process approval decision.',
            ], $result['status']);
        }

        $updated = $result['item'];
        $rule = $this->workflow->resolveRule($tenant->id, $updated->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        return response()->json([
            'item' => $this->serializeItem(
                $request,
                $updated,
                $tenant,
                $actor,
                $actor->isTenantAdmin(),
                $this->workflow->activeDeputyFor($actor) !== null,
                $managerLimit,
            ),
            'escalated' => (bool) ($result['escalated'] ?? false),
        ]);
    }

    /**
     * @param  ?array<string, mixed>  $subjectDetails
     * @return array<string, mixed>
     */
    private function serializeItem(
        Request $request,
        ApprovalItem $item,
        Tenant $tenant,
        User $actor,
        bool $isTa,
        bool $isDeputy,
        float $managerLimit,
        ?array $subjectDetails = null,
    ): array {
        if ($subjectDetails === null) {
            $resolved = $this->subjectDetailsResolver->resolveMany($tenant->id, collect([$item]));
            $subjectDetails = $resolved[$item->id] ?? null;
        }

        return (new ApprovalItemResource(
            resource: $item,
            tenant: $tenant,
            actor: $actor,
            isTa: $isTa,
            isDeputy: $isDeputy,
            bulkCheck: $this->workflow->evaluateBulkEligibility($item, $managerLimit),
            subjectDetails: $subjectDetails,
        ))->resolve($request);
    }
}
