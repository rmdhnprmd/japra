<?php

declare(strict_types=1);

namespace App\Http\Controllers\Projects;

use App\Actions\Projects\ManageProjectAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\StoreProjectRequest;
use App\Http\Requests\Projects\UpdateProjectRequest;
use App\Models\Branch;
use App\Models\Project;
use App\Services\Projects\ProjectAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ProjectController extends Controller
{
    public function __construct(
        private readonly ProjectAccessService $access,
        private readonly ManageProjectAction $projectAction,
    ) {}

    public function index(Request $request): JsonResponse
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
            anyPermissions: ['projects.view', 'projects.manage', 'sales.create_invoice', 'purchasing.view', 'purchasing.create_po', 'finance.view', 'finance.journal_create'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;
        $status = $request->query('status') ? (string) $request->query('status') : null;
        $search = $request->query('q') ? (string) $request->query('q') : null;

        return response()->json($this->projectAction->overview($tenant, $branchScope, $status, $search));
    }

    public function show(Request $request, string $projectId): JsonResponse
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
            anyPermissions: ['projects.view', 'projects.manage', 'sales.create_invoice'],
            requestedBranchId: $project->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project', $project->id);
        }

        return response()->json($this->projectAction->show($tenant, $project->id));
    }

    public function profitability(Request $request, string $projectId): JsonResponse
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
            anyPermissions: ['projects.view', 'projects.manage', 'sales.create_invoice', 'finance.view'],
            requestedBranchId: $project->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project', $project->id);
        }

        return response()->json($this->projectAction->profitability($project));
    }

    public function store(StoreProjectRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $data = $request->validated();
        $requestedBranchId = isset($data['branch_id'])
            ? (string) $data['branch_id']
            : ($request->header('X-Branch-Id') ? (string) $request->header('X-Branch-Id') : null);
        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['projects.manage'],
            requestedBranchId: $requestedBranchId,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->projectAction->create($tenant, $branch, $actor, $data, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project');
        }

        return response()->json($res['detail'], Response::HTTP_CREATED);
    }

    public function update(UpdateProjectRequest $request, string $projectId): JsonResponse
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

        $res = $this->projectAction->update($tenant, $actor, $project, $request->validated(), $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project', $project->id);
        }

        return response()->json($res['detail']);
    }

    public function upsertMember(Request $request, string $projectId): JsonResponse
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

        $validated = $request->validate([
            'user_id' => ['required', 'uuid'],
            'role_label' => ['nullable', 'string', 'max:80'],
            'hourly_billing_rate' => ['nullable', 'numeric', 'min:0'],
            'cost_rate_per_hour' => ['nullable', 'numeric', 'min:0'],
            'internal_cost_rate' => ['nullable', 'numeric', 'min:0'],
        ]);

        $res = $this->projectAction->upsertMember($tenant, $actor, $project, $validated);
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project', $project->id);
        }

        return response()->json(['member' => $res['member']]);
    }

    public function removeMember(Request $request, string $projectId, string $memberId): JsonResponse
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

        $res = $this->projectAction->removeMember($tenant, $project, $memberId);
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project', $project->id);
        }

        return response()->json(['status' => 'removed']);
    }

    public function close(Request $request, string $projectId): JsonResponse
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

        $res = $this->projectAction->close($tenant, $actor, $project, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project', $project->id);
        }

        return response()->json($res['detail']);
    }
}
