<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageAccountingPeriodAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\RequestPeriodReopenRequest;
use App\Models\AccountingPeriod;
use App\Models\Branch;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AccountingPeriodController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageAccountingPeriodAction $periodAction,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.period_lock'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'accounting_period');
        }

        $branch = $auth['branch'];
        if ($branch instanceof Branch && ! $this->periodExists($tenant->id, $branch->id, now()->format('Y-m'))) {
            $this->periodAction->ensurePeriod($tenant->id, $branch->id, now()->format('Y-m'));
        }

        $periods = AccountingPeriod::query()
            ->with('branch:id,code,name')
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('period_year_month')
            ->limit(60)
            ->get();

        return response()->json([
            'data' => $periods->map(static fn (AccountingPeriod $p): array => [
                'id' => $p->id,
                'branch_id' => $p->branch_id,
                'branch_name' => $p->branch?->name,
                'period_year_month' => $p->period_year_month,
                'status' => $p->status,
                'reopen_count' => (int) $p->reopen_count,
                'reopen_window_ends_at' => $p->reopen_window_ends_at?->toIso8601String(),
                'reopen_reason' => $p->reopen_reason,
                'compliance_clearance_status' => $p->compliance_clearance_status,
                'compliance_clearance_notes' => $p->compliance_clearance_notes,
                'locked_at' => $p->locked_at?->toIso8601String(),
            ])->values()->all(),
        ]);
    }

    public function ensure(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'period_year_month' => ['required', 'regex:/^\d{4}-\d{2}$/'],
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
        [$actor, $tenant] = $this->resolveTenant($request);
        $period = AccountingPeriod::query()->where('tenant_id', $tenant->id)->find($periodId);
        if (! $period instanceof AccountingPeriod) {
            return response()->json(['error' => 'PERIOD_NOT_FOUND', 'message' => 'Accounting period not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.period_lock', 'approvals.approve_level1'],
            requestedBranchId: $period->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'accounting_period', $period->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->periodAction->lock($tenant, $branch, $actor, $period, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'accounting_period', $period->id);
        }

        return response()->json(['data' => $result['period']]);
    }

    public function requestLock(Request $request, string $periodId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $period = AccountingPeriod::query()->where('tenant_id', $tenant->id)->find($periodId);
        if (! $period instanceof AccountingPeriod) {
            return response()->json(['error' => 'PERIOD_NOT_FOUND', 'message' => 'Accounting period not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.period_lock', 'approvals.approve_level1'],
            requestedBranchId: $period->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'accounting_period', $period->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->periodAction->requestLock($tenant, $branch, $actor, $period, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'accounting_period', $period->id);
        }

        return response()->json(['approval_item_id' => $result['approval_item']->id, 'status' => 'ESCALATED']);
    }

    public function requestReopen(RequestPeriodReopenRequest $request, string $periodId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $period = AccountingPeriod::query()->where('tenant_id', $tenant->id)->find($periodId);
        if (! $period instanceof AccountingPeriod) {
            return response()->json(['error' => 'PERIOD_NOT_FOUND', 'message' => 'Accounting period not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.period_lock', 'finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: $period->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'accounting_period', $period->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->periodAction->requestReopen($tenant, $branch, $actor, $period, $request->validated('reason'), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'accounting_period', $period->id);
        }

        return response()->json([
            'data' => $result['period'],
            'compliance_clearance_required' => $result['compliance_clearance_required'],
            'approval_item_id' => $result['approval_item_id'],
        ]);
    }

    private function periodExists(string $tenantId, string $branchId, string $ym): bool
    {
        return AccountingPeriod::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('period_year_month', $ym)
            ->exists();
    }
}
