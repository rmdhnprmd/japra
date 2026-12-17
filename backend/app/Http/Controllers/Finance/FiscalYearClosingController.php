<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\FiscalYearClosingAction;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\FiscalYearClosing;
use App\Services\Accounting\FiscalYearClosingService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class FiscalYearClosingController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly FiscalYearClosingService $closingService,
        private readonly FiscalYearClosingAction $closingAction,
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
            return $this->respondFailure($auth, $request, $actor, 'fiscal_year_closing');
        }

        return response()->json($this->closingService->indexPayload($tenant->id, $auth['branch']));
    }

    public function preview(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'fiscal_year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'retained_earnings_coa_id' => ['nullable', 'uuid'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.period_lock'],
            requestedBranchId: $validated['branch_id'] ?? ($request->query('branch_id') ? (string) $request->query('branch_id') : null),
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fiscal_year_closing');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->closingService->preview(
            tenantId: $tenant->id,
            branch: $branch,
            fiscalYear: (int) $validated['fiscal_year'],
            retainedEarningsCoaId: isset($validated['retained_earnings_coa_id']) ? (string) $validated['retained_earnings_coa_id'] : null,
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'fiscal_year_closing');
        }

        return response()->json(['data' => $res['data']]);
    }

    public function execute(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'fiscal_year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'retained_earnings_coa_id' => ['nullable', 'uuid'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.period_lock', 'finance.journal_create'],
            requestedBranchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fiscal_year_closing');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->closingAction->execute(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            fiscalYear: (int) $validated['fiscal_year'],
            retainedEarningsCoaId: isset($validated['retained_earnings_coa_id']) ? (string) $validated['retained_earnings_coa_id'] : null,
            notes: isset($validated['notes']) ? (string) $validated['notes'] : null,
            ipAddress: $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'fiscal_year_closing');
        }

        return response()->json([
            'data' => FiscalYearClosingService::formatClosing($res['closing']),
        ], Response::HTTP_CREATED);
    }

    public function reverse(Request $request, string $closingId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $closing = FiscalYearClosing::query()->where('tenant_id', $tenant->id)->find($closingId);
        if (! $closing instanceof FiscalYearClosing) {
            return response()->json([
                'error' => 'CLOSING_NOT_FOUND',
                'message' => 'Fiscal year closing record not found.',
            ], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.period_lock', 'finance.journal_create'],
            requestedBranchId: $closing->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fiscal_year_closing', $closing->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->closingAction->reverse(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            closing: $closing,
            reason: (string) $validated['reason'],
            ipAddress: $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'fiscal_year_closing', $closing->id);
        }

        return response()->json([
            'data' => FiscalYearClosingService::formatClosing($res['closing']),
        ]);
    }
}
