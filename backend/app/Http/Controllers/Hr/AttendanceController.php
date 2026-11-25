<?php

declare(strict_types=1);

namespace App\Http\Controllers\Hr;

use App\Actions\Hr\ManageAttendanceAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Hr\RecordAttendanceRequest;
use App\Models\Attendance;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Daily Attendance tracking, CSV/manual entry, & supervisor verification (PRD 17 §7, PRD 23 §3.2).
 */
class AttendanceController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $guard,
        private readonly ManageAttendanceAction $action,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id') ? (string) $request->query('branch_id') : null;

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.view', 'hr.manage_staff', 'hr.payroll_draft'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'attendance');
        }

        $rows = Attendance::query()
            ->where('tenant_id', $tenant->id)
            ->with(['employee:id,employee_code,full_name,position_title', 'recorder:id,full_name', 'verifier:id,full_name'])
            ->when($auth['branch'] !== null, static fn ($q) => $q->where('branch_id', $auth['branch']->id))
            ->when($request->query('date_from'), static fn ($q, $d) => $q->whereDate('attendance_date', '>=', (string) $d))
            ->when($request->query('date_to'), static fn ($q, $d) => $q->whereDate('attendance_date', '<=', (string) $d))
            ->when($request->query('employee_id'), static fn ($q, $e) => $q->where('employee_id', (string) $e))
            ->orderByDesc('attendance_date')
            ->limit(200)
            ->get()
            ->map(static fn (Attendance $a): array => [
                'id' => $a->id,
                'branch_id' => $a->branch_id,
                'employee_id' => $a->employee_id,
                'employee_code' => $a->employee?->employee_code,
                'employee_name' => $a->employee?->full_name,
                'attendance_date' => $a->attendance_date?->toDateString(),
                'status' => $a->status,
                'clock_in_at' => $a->clock_in_at?->toIso8601String(),
                'clock_out_at' => $a->clock_out_at?->toIso8601String(),
                'overtime_hours' => (float) $a->overtime_hours,
                'source' => $a->source,
                'notes' => $a->notes,
                'recorded_by' => $a->recorded_by,
                'recorded_by_name' => $a->recorder?->full_name,
                'verified_by' => $a->verified_by,
                'verified_by_name' => $a->verifier?->full_name,
                'verified_at' => $a->verified_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        return response()->json(['data' => $rows]);
    }

    public function store(RecordAttendanceRequest $request): JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'attendance');
        }

        $res = $this->action->recordBatch(
            tenant: $tenant,
            branch: $auth['branch'],
            actor: $actor,
            records: $validated['records'],
            source: (string) ($validated['source'] ?? 'MANUAL'),
            ipAddress: $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'attendance');
        }

        return response()->json([
            'data' => array_map(static fn (Attendance $a): array => [
                'id' => $a->id,
                'employee_id' => $a->employee_id,
                'employee_name' => $a->employee?->full_name,
                'attendance_date' => $a->attendance_date?->toDateString(),
                'status' => $a->status,
                'overtime_hours' => (float) $a->overtime_hours,
                'source' => $a->source,
            ], $res['records']),
        ], Response::HTTP_CREATED);
    }

    public function verify(Request $request, string $attendanceId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        /** @var Attendance $attendance */
        $attendance = Attendance::query()->where('tenant_id', $tenant->id)->findOrFail($attendanceId);

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.manage_staff'],
            requestedBranchId: $attendance->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'attendance', $attendance->id);
        }

        $res = $this->action->verify($tenant, $auth['branch'], $actor, $attendance, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'attendance', $attendance->id);
        }

        $verified = $res['attendance'];

        return response()->json([
            'data' => [
                'id' => $verified->id,
                'verified_by' => $verified->verified_by,
                'verified_by_name' => $verified->verifier?->full_name,
                'verified_at' => $verified->verified_at?->toIso8601String(),
            ],
        ]);
    }
}
