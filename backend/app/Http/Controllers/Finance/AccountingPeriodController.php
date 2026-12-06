<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageAccountingPeriodAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\RequestPeriodReopenRequest;
use App\Http\Resources\Finance\AccountingPeriodResource;
use App\Models\AccountingPeriod;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\PeriodLockGuardService;
use App\Services\Finance\FinanceDocumentTraceService;
use App\Services\Finance\FinanceStageResponsibilityResolver;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AccountingPeriodController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageAccountingPeriodAction $periodAction,
        private readonly PeriodLockGuardService $lockGuard,
        private readonly FinanceDocumentTraceService $traceService,
        private readonly FinanceStageResponsibilityResolver $stageResolver,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            $tenant,
            $actor,
            ['finance.view', 'finance.period_lock'],
            $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            false,
            false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'accounting_period');
        }

        return response()->json(AccountingPeriodResource::indexPayload($tenant->id, $auth['branch']));
    }

    public function show(Request $request, string $periodId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $period = AccountingPeriod::query()
            ->with(['branch:id,code,name', 'locker:id,full_name', 'reopenRequester:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->find($periodId);

        if (! $period instanceof AccountingPeriod) {
            return response()->json(['error' => 'PERIOD_NOT_FOUND', 'message' => 'Accounting period not found.'], Response::HTTP_NOT_FOUND);
        }

        if ($period->compliance_decided_by !== null) {
            $period->loadMissing('complianceDecider:id,full_name');
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.period_lock', 'approvals.approve_level1'],
            requestedBranchId: $period->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'accounting_period', $period->id);
        }

        $guards = $this->lockGuard->inspectChecklist($tenant->id, $period->branch_id, $period->period_year_month);
        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$period->id]);
        $lockApproval = $activeApprovals['PERIOD_LOCK:'.$period->id] ?? null;
        $reopenApproval = $activeApprovals['PERIOD_REOPEN:'.$period->id] ?? null;
        $activeApproval = $reopenApproval ?? $lockApproval;

        $trace = $this->traceService->forAccountingPeriod($period, $guards, $actor, $lockApproval, $reopenApproval);
        $auditTimeline = $this->auditTimelineLoader->loadForSubject($tenant->id, ['PERIOD_LOCK', 'PERIOD_REOPEN'], $period->id);

        return response()->json([
            'data' => AccountingPeriodResource::formatDetail($period, $guards, $activeApproval, $trace, $auditTimeline),
        ]);
    }

    public function ensure(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'period_year_month' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.period_lock', 'finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: $validated['branch_id'] ?? null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'accounting_period');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $period = $this->periodAction->ensurePeriod($tenant->id, $branch->id, $validated['period_year_month']);

        return response()->json(['data' => $period->load('branch')], Response::HTTP_CREATED);
    }

    public function lock(Request $request, string $periodId): JsonResponse
    {
        $ctx = $this->resolvePeriodAndAuthorize($request, $periodId, ['finance.period_lock', 'approvals.approve_level1']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->periodAction->lock($ctx['tenant'], $ctx['branch'], $ctx['actor'], $ctx['period'], $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $ctx['actor'], 'accounting_period', $ctx['period']->id);
        }

        return response()->json(['data' => $result['period']]);
    }

    public function requestLock(Request $request, string $periodId): JsonResponse
    {
        $ctx = $this->resolvePeriodAndAuthorize($request, $periodId, ['finance.period_lock', 'approvals.approve_level1']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->periodAction->requestLock($ctx['tenant'], $ctx['branch'], $ctx['actor'], $ctx['period'], $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $ctx['actor'], 'accounting_period', $ctx['period']->id);
        }

        return response()->json(['approval_item_id' => $result['approval_item']->id, 'status' => 'ESCALATED']);
    }

    public function requestReopen(RequestPeriodReopenRequest $request, string $periodId): JsonResponse
    {
        $ctx = $this->resolvePeriodAndAuthorize($request, $periodId, ['finance.period_lock', 'finance.journal_create', 'approvals.approve_level1']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->periodAction->requestReopen($ctx['tenant'], $ctx['branch'], $ctx['actor'], $ctx['period'], $request->validated('reason'), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $ctx['actor'], 'accounting_period', $ctx['period']->id);
        }

        return response()->json([
            'data' => $result['period'],
            'compliance_clearance_required' => $result['compliance_clearance_required'],
            'approval_item_id' => $result['approval_item_id'],
        ]);
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{actor: User, tenant: Tenant, branch: Branch, period: AccountingPeriod}
     */
    private function resolvePeriodAndAuthorize(Request $request, string $periodId, array $permissions): JsonResponse|array
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $period = AccountingPeriod::query()->where('tenant_id', $tenant->id)->find($periodId);
        if (! $period instanceof AccountingPeriod) {
            return response()->json(['error' => 'PERIOD_NOT_FOUND', 'message' => 'Accounting period not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, $permissions, $period->branch_id, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'accounting_period', $period->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];

        return ['actor' => $actor, 'tenant' => $tenant, 'branch' => $branch, 'period' => $period];
    }
}
