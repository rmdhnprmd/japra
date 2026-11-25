<?php

declare(strict_types=1);

namespace App\Http\Controllers\Hr;

use App\Actions\Hr\ManageShiftAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Hr\UpdateShiftRequest;
use App\Http\Requests\Hr\UpsertShiftRequest;
use App\Models\WorkShift;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Branch weekly staff work shift scheduling API (PRD 17 §7, PRD 23 §3.2).
 */
class ShiftController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $guard,
        private readonly ManageShiftAction $action,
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
            return $this->respondFailure($auth, $request, $actor, 'work_shift');
        }

        $shifts = WorkShift::query()
            ->where('tenant_id', $tenant->id)
            ->with(['employee:id,employee_code,full_name,position_title', 'creator:id,full_name'])
            ->when($auth['branch'] !== null, static fn ($q) => $q->where('branch_id', $auth['branch']->id))
            ->when($request->query('date_from'), static fn ($q, $d) => $q->whereDate('shift_date', '>=', (string) $d))
            ->when($request->query('date_to'), static fn ($q, $d) => $q->whereDate('shift_date', '<=', (string) $d))
            ->orderBy('shift_date')
            ->orderBy('start_time')
            ->limit(200)
            ->get()
            ->map(static fn (WorkShift $s): array => [
                'id' => $s->id,
                'branch_id' => $s->branch_id,
                'employee_id' => $s->employee_id,
                'employee_code' => $s->employee?->employee_code,
                'employee_name' => $s->employee?->full_name,
                'shift_date' => $s->shift_date?->toDateString(),
                'shift_name' => $s->shift_name,
                'start_time' => substr((string) $s->start_time, 0, 5),
                'end_time' => substr((string) $s->end_time, 0, 5),
                'notes' => $s->notes,
                'created_by_name' => $s->creator?->full_name,
            ])
            ->values()
            ->all();

        return response()->json(['data' => $shifts]);
    }

    public function store(UpsertShiftRequest $request): JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'work_shift');
        }

        $res = $this->action->upsertBatch($tenant, $auth['branch'], $actor, $validated['shifts'], $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'work_shift');
        }

        return response()->json([
            'data' => array_map(static fn (WorkShift $s): array => [
                'id' => $s->id,
                'employee_id' => $s->employee_id,
                'employee_name' => $s->employee?->full_name,
                'shift_date' => $s->shift_date?->toDateString(),
                'shift_name' => $s->shift_name,
                'start_time' => substr((string) $s->start_time, 0, 5),
                'end_time' => substr((string) $s->end_time, 0, 5),
            ], $res['shifts']),
        ], Response::HTTP_CREATED);
    }

    public function update(UpdateShiftRequest $request, string $shiftId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        /** @var WorkShift $shift */
        $shift = WorkShift::query()->where('tenant_id', $tenant->id)->findOrFail($shiftId);

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.manage_staff'],
            requestedBranchId: $shift->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'work_shift', $shift->id);
        }

        $res = $this->action->update($tenant, $auth['branch'], $actor, $shift, $request->validated(), $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'work_shift', $shift->id);
        }

        $s = $res['shift'];

        return response()->json([
            'data' => [
                'id' => $s->id,
                'shift_date' => $s->shift_date?->toDateString(),
                'shift_name' => $s->shift_name,
                'start_time' => substr((string) $s->start_time, 0, 5),
                'end_time' => substr((string) $s->end_time, 0, 5),
                'notes' => $s->notes,
            ],
        ]);
    }
}
