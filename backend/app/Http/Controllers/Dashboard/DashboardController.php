<?php

declare(strict_types=1);

namespace App\Http\Controllers\Dashboard;

use App\Http\Controllers\Controller;
use App\Services\Dashboard\BranchManagerDashboardBuilder;
use App\Services\Dashboard\DashboardViewModeResolver;
use App\Services\Dashboard\ExecutiveDashboardBuilder;
use App\Services\Dashboard\OperationalStaffDashboardBuilder;
use App\Services\Dashboard\RealtimeApprovalCounterService;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sprint 2B Role-Aware Dashboard Summary API (PRD 03 §6.2, PRD 16 §4.2, PRD 17 §4):
 * - Historical aggregates execute on pgsql_read (Read-Replica via TenantScope)
 * - Real-time approval badge counts execute on pgsql_write (Primary, zero lag)
 * - Enforces zero payroll leakage on Branch Manager dashboard & Gate 2 escalation volume telemetry (>15/day for 3 business days)
 */
class DashboardController extends Controller
{
    public function __construct(
        private readonly RealtimeApprovalCounterService $realtimeCounters,
        private readonly ExecutiveDashboardBuilder $executiveBuilder,
        private readonly BranchManagerDashboardBuilder $branchManagerBuilder,
        private readonly OperationalStaffDashboardBuilder $staffBuilder,
        private readonly DashboardViewModeResolver $viewModeResolver,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    public function summary(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing(['roles', 'branch:id,name,code,timezone']);

        $viewMode = $this->viewModeResolver->resolve($actor);
        $isTa = $viewMode === DashboardViewModeResolver::VIEW_EXECUTIVE_TA;
        $requestedBranchId = trim((string) $request->query('branch_id', ''));

        // Single-Branch Scope enforcement for non-TA users (PRD 17 §1.1)
        if (! $isTa && $requestedBranchId !== '' && $actor->branch_id !== null && $requestedBranchId !== $actor->branch_id) {
            return $this->sodEngine->blockResponse(
                payload: $this->sodEngine->branchContextMismatch($actor->branch_id, $requestedBranchId),
                httpStatus: Response::HTTP_FORBIDDEN,
                actor: $actor,
                targetType: 'dashboard',
                targetId: null,
                ipAddress: $request->ip(),
            );
        }

        // Validate branch_id for Tenant Admin to prevent malformed UUID 500s or silent cross-tenant zeroed responses
        if ($isTa && $requestedBranchId !== '') {
            if (! Str::isUuid($requestedBranchId)) {
                throw ValidationException::withMessages([
                    'branch_id' => ['The branch_id must be a valid UUID.'],
                ]);
            }

            $branchExists = DB::table('branches')
                ->where('tenant_id', $tenant->id)
                ->where('id', $requestedBranchId)
                ->exists();

            if (! $branchExists) {
                throw ValidationException::withMessages([
                    'branch_id' => ['The selected branch does not belong to this workspace.'],
                ]);
            }
        }

        // Real-time primary DB approval counters (zero replication lag)
        $realtimeApprovals = $this->realtimeCounters->read($tenant->id, $actor, $isTa);

        if ($viewMode === DashboardViewModeResolver::VIEW_EXECUTIVE_TA) {
            return response()->json($this->executiveBuilder->build($tenant, $requestedBranchId, $realtimeApprovals));
        }

        if ($viewMode === DashboardViewModeResolver::VIEW_BRANCH_MANAGER) {
            return response()->json($this->branchManagerBuilder->build($tenant, $actor, $realtimeApprovals));
        }

        return response()->json($this->staffBuilder->build($tenant, $actor, $realtimeApprovals));
    }
}
