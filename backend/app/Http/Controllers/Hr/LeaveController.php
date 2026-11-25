<?php

declare(strict_types=1);

namespace App\Http\Controllers\Hr;

use App\Actions\Hr\ManageLeaveAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Hr\DecideLeaveRequest;
use App\Http\Requests\Hr\StoreLeaveRequest;
use App\Models\LeaveRequest;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Employee Leave requests, annual quota validation, and supervisor approval (PRD 23 §3.2).
 */
class LeaveController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $guard,
        private readonly ManageLeaveAction $action,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id') ? (string) $request->query('branch_id') : null;

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.view', 'hr.manage_staff'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'leave_request');
        }

        $leaves = LeaveRequest::query()
            ->where('tenant_id', $tenant->id)
            ->with(['employee:id,employee_code,full_name,annual_leave_quota,annual_leave_used', 'requester:id,full_name', 'decider:id,full_name'])
            ->when($auth['branch'] !== null, static fn ($q) => $q->where('branch_id', $auth['branch']->id))
            ->when($request->query('status'), static fn ($q, $s) => $q->where('status', strtoupper((string) $s)))
            ->orderByDesc('created_at')
            ->limit(200)
            ->get()
            ->map(static fn (LeaveRequest $l): array => [
                'id' => $l->id,
                'branch_id' => $l->branch_id,
                'employee_id' => $l->employee_id,
                'employee_code' => $l->employee?->employee_code,
                'employee_name' => $l->employee?->full_name,
                'annual_leave_remaining' => $l->employee !== null
                    ? max(0, (int) $l->employee->annual_leave_quota - (int) $l->employee->annual_leave_used)
                    : 0,
                'leave_type' => $l->leave_type,
                'start_date' => $l->start_date?->toDateString(),
                'end_date' => $l->end_date?->toDateString(),
                'total_days' => (int) $l->total_days,
                'reason' => $l->reason,
                'status' => $l->status,
                'requested_by_name' => $l->requester?->full_name,
                'decided_by_name' => $l->decider?->full_name,
                'decided_at' => $l->decided_at?->toIso8601String(),
                'decision_notes' => $l->decision_notes,
            ])
            ->values()
            ->all();

        return response()->json(['data' => $leaves]);
    }

    public function store(StoreLeaveRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.manage_staff'],
            requestedBranchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'leave_request');
        }

        $res = $this->action->submit($tenant, $auth['branch'], $actor, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'leave_request');
        }

        $l = $res['leave'];

        return response()->json([
            'data' => [
                'id' => $l->id,
                'employee_id' => $l->employee_id,
                'employee_name' => $l->employee?->full_name,
                'leave_type' => $l->leave_type,
                'start_date' => $l->start_date?->toDateString(),
                'end_date' => $l->end_date?->toDateString(),
                'total_days' => (int) $l->total_days,
                'status' => $l->status,
            ],
        ], Response::HTTP_CREATED);
    }

    public function decide(DecideLeaveRequest $request, string $leaveId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        /** @var LeaveRequest $leave */
        $leave = LeaveRequest::query()->where('tenant_id', $tenant->id)->findOrFail($leaveId);

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.manage_staff'],
            requestedBranchId: $leave->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'leave_request', $leave->id);
        }

        $validated = $request->validated();
        $res = $this->action->decide(
            $tenant,
            $auth['branch'],
            $actor,
            $leave,
            (string) $validated['decision'],
            $validated['decision_notes'] ?? null,
            $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'leave_request', $leave->id);
        }

        $l = $res['leave'];

        return response()->json([
            'data' => [
                'id' => $l->id,
                'status' => $l->status,
                'decided_by_name' => $l->decider?->full_name,
                'decided_at' => $l->decided_at?->toIso8601String(),
                'decision_notes' => $l->decision_notes,
            ],
        ]);
    }
}
