<?php

declare(strict_types=1);

namespace App\Http\Controllers\Projects;

use App\Actions\Projects\IssueProjectInvoiceAction;
use App\Actions\Projects\ManageProjectMilestoneAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\AttachDeliverableRequest;
use App\Http\Requests\Projects\IssueProjectInvoiceRequest;
use App\Http\Requests\Projects\RequestMilestoneBillingRequest;
use App\Http\Requests\Projects\StoreProjectMilestoneRequest;
use App\Http\Requests\Projects\UpdateProjectMilestoneRequest;
use App\Models\Branch;
use App\Models\Project;
use App\Models\ProjectMilestone;
use App\Services\Projects\ProjectAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ProjectMilestoneController extends Controller
{
    public function __construct(
        private readonly ProjectAccessService $access,
        private readonly ManageProjectMilestoneAction $milestoneAction,
        private readonly IssueProjectInvoiceAction $invoiceAction,
    ) {}

    public function billingQueue(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $requestedBranchId = $request->query('branch_id')
            ? (string) $request->query('branch_id')
            : ($request->header('X-Branch-Id') ? (string) $request->header('X-Branch-Id') : null);
        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['projects.view', 'projects.manage', 'sales.create_invoice', 'approvals.approve_level1'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_milestone');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;

        return response()->json([
            'items' => $this->milestoneAction->billingQueue($tenant, $branchScope),
        ]);
    }

    public function store(StoreProjectMilestoneRequest $request, string $projectId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $project = Project::query()->where('tenant_id', $tenant->id)->find($projectId);
        if (! $project instanceof Project) {
            return response()->json(['error' => 'PROJECT_NOT_FOUND', 'message' => 'Project not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['projects.manage'],
            requestedBranchId: $project->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project', $project->id);
        }

        $res = $this->milestoneAction->createMilestone($tenant, $actor, $project, $request->validated(), $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project', $project->id);
        }

        return response()->json(['milestone' => $res['milestone']], Response::HTTP_CREATED);
    }

    public function update(UpdateProjectMilestoneRequest $request, string $projectId, string $milestoneId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $resolved = $this->resolveProjectAndMilestone($tenant->id, $projectId, $milestoneId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$project, $milestone] = $resolved;

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['projects.manage'],
            requestedBranchId: $project->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_milestone', $milestone->id);
        }

        $res = $this->milestoneAction->updateMilestone($tenant, $actor, $project, $milestone, $request->validated());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project_milestone', $milestone->id);
        }

        return response()->json(['milestone' => $res['milestone']]);
    }

    public function uploadDeliverable(AttachDeliverableRequest $request, string $projectId, string $milestoneId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $resolved = $this->resolveProjectAndMilestone($tenant->id, $projectId, $milestoneId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$project, $milestone] = $resolved;

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['projects.manage'],
            requestedBranchId: $project->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_milestone', $milestone->id);
        }

        $res = $this->milestoneAction->attachDeliverable(
            tenant: $tenant,
            actor: $actor,
            project: $project,
            milestone: $milestone,
            file: $request->file('file'),
            data: $request->validated(),
            ipAddress: $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project_milestone', $milestone->id);
        }

        return response()->json(['milestone' => $res['milestone']]);
    }

    public function requestBilling(RequestMilestoneBillingRequest $request, string $projectId, string $milestoneId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $resolved = $this->resolveProjectAndMilestone($tenant->id, $projectId, $milestoneId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$project, $milestone] = $resolved;

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['projects.manage'],
            requestedBranchId: $project->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_milestone', $milestone->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->milestoneAction->requestBilling($tenant, $branch, $actor, $project, $milestone, $request->validated(), $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project_milestone', $milestone->id);
        }

        return response()->json([
            'milestone' => $res['milestone'],
            'approval_item_id' => $res['approval_item_id'],
            'tier_level' => $res['tier_level'],
            'approval_status' => $res['approval_status'],
            'rule_code' => $res['rule_code'],
        ]);
    }

    public function decideBilling(Request $request, string $projectId, string $milestoneId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $resolved = $this->resolveProjectAndMilestone($tenant->id, $projectId, $milestoneId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$project, $milestone] = $resolved;

        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:APPROVE,REQUEST_REVISION,REQUEST_CHANGES,REJECT'],
            'decision_notes' => ['nullable', 'string', 'max:1000'],
            'version' => ['nullable', 'integer', 'min:1'],
            'online_pin' => ['nullable', 'string'],
            'override_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $res = $this->milestoneAction->decideBilling(
            tenant: $tenant,
            actor: $actor,
            project: $project,
            milestone: $milestone,
            decision: (string) $validated['decision'],
            data: $validated,
            ipAddress: $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project_milestone', $milestone->id);
        }

        return response()->json([
            'milestone' => $res['milestone'],
            'approval_status' => $res['approval_status'],
            'escalated' => $res['escalated'],
        ]);
    }

    public function issueInvoice(IssueProjectInvoiceRequest $request, string $projectId, string $milestoneId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $resolved = $this->resolveProjectAndMilestone($tenant->id, $projectId, $milestoneId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$project, $milestone] = $resolved;

        $auth = $this->access->authorizeAll(
            tenant: $tenant,
            actor: $actor,
            allPermissions: ['sales.create_invoice', 'projects.view'],
            requestedBranchId: $project->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_milestone', $milestone->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->invoiceAction->execute(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            project: $project,
            milestone: $milestone,
            data: $request->validated(),
            idempotencyKey: $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null,
            ipAddress: $request->ip(),
        );

        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project_milestone', $milestone->id);
        }

        return response()->json([
            'sales_invoice' => $res['sales_invoice'],
            'journal_entry_id' => $res['journal_entry_id'],
            'milestone' => $res['milestone'],
            'project_status' => $res['project_status'],
        ], Response::HTTP_CREATED);
    }

    /**
     * @return array{0: Project, 1: ProjectMilestone}|JsonResponse
     */
    private function resolveProjectAndMilestone(string $tenantId, string $projectId, string $milestoneId): array|JsonResponse
    {
        $project = Project::query()->where('tenant_id', $tenantId)->find($projectId);
        if (! $project instanceof Project) {
            return response()->json(['error' => 'PROJECT_NOT_FOUND', 'message' => 'Project not found.'], Response::HTTP_NOT_FOUND);
        }

        $milestone = ProjectMilestone::query()
            ->where('tenant_id', $tenantId)
            ->where('project_id', $project->id)
            ->find($milestoneId);
        if (! $milestone instanceof ProjectMilestone) {
            return response()->json(['error' => 'MILESTONE_NOT_FOUND', 'message' => 'Project milestone not found.'], Response::HTTP_NOT_FOUND);
        }

        return [$project, $milestone];
    }
}
