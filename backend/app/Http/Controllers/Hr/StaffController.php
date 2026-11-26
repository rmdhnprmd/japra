<?php

declare(strict_types=1);

namespace App\Http\Controllers\Hr;

use App\Actions\Hr\ResetStaffCredentialsAction;
use App\Actions\Hr\UpsertEmployeeAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Hr\ResetStaffCredentialsRequest;
use App\Http\Requests\Hr\StoreEmployeeRequest;
use App\Http\Requests\Hr\UpdateEmployeeRequest;
use App\Http\Resources\Hr\EmployeeResource;
use App\Models\Branch;
use App\Models\Employee;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Hr\HrAccessService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * HR Staff Directory & Non-Email Credential Reset API (PRD 17 §2.3, PRD 23 §3.2).
 */
class StaffController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $guard,
        private readonly HrAccessService $hrAccess,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly UpsertEmployeeAction $upsertAction,
        private readonly ResetStaffCredentialsAction $resetAction,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id') ? (string) $request->query('branch_id') : null;

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.view', 'hr.manage_staff', 'hr.payroll_draft', 'hr.payroll_verify'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee');
        }

        $deputy = ! $actor->isTenantAdmin() ? $this->approvalWorkflow->activeDeputyFor($actor) : null;
        $branchFilter = $auth['branch']?->id;

        $employees = Employee::query()
            ->where('tenant_id', $tenant->id)
            ->with(['branch:id,name,code', 'user:id,staff_id,email,branch_id'])
            ->when($branchFilter !== null, static fn ($q) => $q->where('branch_id', $branchFilter))
            ->orderBy('full_name')
            ->get();

        $claimsByUser = DB::table('employee_shortage_claims')
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->where('remaining_balance', '>', 0)
            ->groupBy('employee_user_id')
            ->selectRaw('employee_user_id, COALESCE(SUM(remaining_balance), 0) as open_balance')
            ->pluck('open_balance', 'employee_user_id')
            ->all();

        $isTa = $actor->isTenantAdmin();
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');

        $payload = $employees->map(function (Employee $emp) use ($request, $actor, $deputy, $claimsByUser, $isTa, $isBm): array {
            $salaryVisible = $this->hrAccess->canViewSalaryFor($actor, $emp, $deputy);
            $canReset = ($isTa || ($isBm && $emp->branch_id === $actor->branch_id))
                && $emp->user !== null
                && $emp->user->email === null
                && $emp->user->staff_id !== null
                && $emp->user->id !== $actor->id;

            return (new EmployeeResource(
                resource: $emp,
                salaryVisible: $salaryVisible,
                batchScope: $this->hrAccess->resolveBatchScope($emp),
                canResetCredentials: $canReset,
                openShortageClaimBalance: (float) ($claimsByUser[$emp->user_id ?? ''] ?? 0),
            ))->resolve($request);
        })->values()->all();

        return response()->json([
            'data' => $payload,
            'salary_access_restricted' => $isBm || ($deputy !== null && ! $deputy->grant_payroll_final),
        ]);
    }

    public function store(StoreEmployeeRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');
        $validated = $request->validated();
        $requestedBranchId = isset($validated['branch_id']) ? (string) $validated['branch_id'] : null;

        // TA is allowed to configure master Employee compensation/profiles even in STRICT mode
        if (! $actor->isTenantAdmin()) {
            $auth = $this->guard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['hr.manage_staff'],
                requestedBranchId: $requestedBranchId,
                isMutation: true,
                requireBranch: true,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'employee');
            }
            $branch = $auth['branch'];
        } else {
            $branch = $requestedBranchId !== null
                ? Branch::query()->where('tenant_id', $tenant->id)->find($requestedBranchId)
                : Branch::query()->where('tenant_id', $tenant->id)->orderBy('created_at')->first();
        }

        $res = $this->upsertAction->create($tenant, $branch, $actor, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'employee');
        }

        $emp = $res['employee'];
        $salaryVisible = $this->hrAccess->canViewSalaryFor($actor, $emp);

        return response()->json([
            'data' => (new EmployeeResource(
                resource: $emp,
                salaryVisible: $salaryVisible,
                batchScope: $this->hrAccess->resolveBatchScope($emp),
                canResetCredentials: false,
                openShortageClaimBalance: 0.0,
            ))->resolve($request),
        ], Response::HTTP_CREATED);
    }

    public function update(UpdateEmployeeRequest $request, string $employeeId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');
        /** @var Employee $employee */
        $employee = Employee::query()->where('tenant_id', $tenant->id)->findOrFail($employeeId);

        if (! $actor->isTenantAdmin()) {
            $auth = $this->guard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['hr.manage_staff'],
                requestedBranchId: $employee->branch_id,
                isMutation: true,
                requireBranch: true,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'employee', $employee->id);
            }
        }

        $res = $this->upsertAction->update($tenant, $actor, $employee, $request->validated(), $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'employee', $employee->id);
        }

        $updated = $res['employee'];
        $salaryVisible = $this->hrAccess->canViewSalaryFor($actor, $updated);

        return response()->json([
            'data' => (new EmployeeResource(
                resource: $updated,
                salaryVisible: $salaryVisible,
                batchScope: $this->hrAccess->resolveBatchScope($updated),
                canResetCredentials: false,
                openShortageClaimBalance: 0.0,
            ))->resolve($request),
        ]);
    }

    public function resetCredentials(ResetStaffCredentialsRequest $request, string $employeeId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        /** @var Employee $employee */
        $employee = Employee::query()->where('tenant_id', $tenant->id)->findOrFail($employeeId);

        $res = $this->resetAction->execute($tenant, $actor, $employee, $request->validated(), $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'employee', $employee->id);
        }

        return response()->json($res['body']);
    }
}
