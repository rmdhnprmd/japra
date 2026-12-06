<?php

declare(strict_types=1);

namespace App\Http\Controllers\Projects;

use App\Actions\Projects\ManageProjectTimesheetAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Projects\DecideProjectTimesheetRequest;
use App\Http\Requests\Projects\StoreProjectTimesheetRequest;
use App\Http\Requests\Projects\UpdateProjectTimesheetRequest;
use App\Models\Branch;
use App\Models\ProjectTimesheet;
use App\Services\Projects\ProjectAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ProjectTimesheetController extends Controller
{
    public function __construct(
        private readonly ProjectAccessService $access,
        private readonly ManageProjectTimesheetAction $timesheetAction,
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
            anyPermissions: ['projects.view', 'projects.manage'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_timesheet');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;

        return response()->json($this->timesheetAction->list($tenant, $branchScope, [
            'project_id' => $request->query('project_id'),
            'status' => $request->query('status'),
            'user_id' => $request->query('user_id'),
        ]));
    }

    public function summary(Request $request): JsonResponse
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
            anyPermissions: ['projects.view', 'hr.view', 'hr.payroll_draft', 'finance.view'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_timesheet_summary');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;

        return response()->json($this->timesheetAction->summary($tenant, $branchScope, [
            'project_id' => $request->query('project_id'),
            'period_start' => $request->query('period_start'),
            'period_end' => $request->query('period_end'),
        ]));
    }

    public function store(StoreProjectTimesheetRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $data = $request->validated();
        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['projects.manage'],
            requestedBranchId: $request->header('X-Branch-Id') ? (string) $request->header('X-Branch-Id') : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_timesheet');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->timesheetAction->create($tenant, $branch, $actor, $data, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project_timesheet');
        }

        return response()->json(['timesheet' => $res['timesheet']], Response::HTTP_CREATED);
    }

    public function update(UpdateProjectTimesheetRequest $request, string $timesheetId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $timesheet = ProjectTimesheet::query()->where('tenant_id', $tenant->id)->find($timesheetId);
        if (! $timesheet instanceof ProjectTimesheet) {
            return response()->json(['error' => 'TIMESHEET_NOT_FOUND', 'message' => 'Timesheet not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['projects.manage'],
            requestedBranchId: $timesheet->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_timesheet', $timesheet->id);
        }

        $res = $this->timesheetAction->update($tenant, $actor, $timesheet, $request->validated());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project_timesheet', $timesheet->id);
        }

        return response()->json(['timesheet' => $res['timesheet']]);
    }

    public function submit(Request $request, string $timesheetId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $timesheet = ProjectTimesheet::query()->where('tenant_id', $tenant->id)->find($timesheetId);
        if (! $timesheet instanceof ProjectTimesheet) {
            return response()->json(['error' => 'TIMESHEET_NOT_FOUND', 'message' => 'Timesheet not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['projects.manage'],
            requestedBranchId: $timesheet->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'project_timesheet', $timesheet->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->timesheetAction->submit($tenant, $branch, $actor, $timesheet, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project_timesheet', $timesheet->id);
        }

        return response()->json([
            'timesheet' => $res['timesheet'],
            'approval_item_id' => $res['approval_item_id'],
            'escalated' => $res['escalated'],
            'rule_code' => $res['rule_code'],
        ]);
    }

    public function decide(DecideProjectTimesheetRequest $request, string $timesheetId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $timesheet = ProjectTimesheet::query()->where('tenant_id', $tenant->id)->find($timesheetId);
        if (! $timesheet instanceof ProjectTimesheet) {
            return response()->json(['error' => 'TIMESHEET_NOT_FOUND', 'message' => 'Timesheet not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validated();
        $res = $this->timesheetAction->decide(
            tenant: $tenant,
            actor: $actor,
            timesheet: $timesheet,
            decision: (string) $validated['decision'],
            data: $validated,
            ipAddress: $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'project_timesheet', $timesheet->id);
        }

        return response()->json(['timesheet' => $res['timesheet']]);
    }
}
