<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Http\Controllers\Controller;
use App\Services\Accounting\FinancialReportService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class FinancialReportController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly FinancialReportService $reports,
    ) {}

    public function trialBalance(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'financial_report');
        }

        $validated = $request->validate([
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => $request->filled('date_from')
                ? ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from']
                : ['nullable', 'date_format:Y-m-d'],
        ]);

        return response()->json($this->reports->trialBalance(
            tenantId: $tenant->id,
            branch: $auth['branch'],
            dateFrom: isset($validated['date_from']) ? (string) $validated['date_from'] : null,
            dateTo: isset($validated['date_to']) ? (string) $validated['date_to'] : null,
        ));
    }

    public function profitLoss(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'financial_report');
        }

        $validated = $request->validate([
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => $request->filled('date_from')
                ? ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from']
                : ['nullable', 'date_format:Y-m-d'],
        ]);

        return response()->json($this->reports->profitAndLoss(
            tenantId: $tenant->id,
            branch: $auth['branch'],
            dateFrom: isset($validated['date_from']) ? (string) $validated['date_from'] : null,
            dateTo: isset($validated['date_to']) ? (string) $validated['date_to'] : null,
        ));
    }

    public function balanceSheet(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'financial_report');
        }

        $validated = $request->validate([
            'as_of_date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        return response()->json($this->reports->balanceSheet(
            tenantId: $tenant->id,
            branch: $auth['branch'],
            asOfDate: isset($validated['as_of_date']) ? (string) $validated['as_of_date'] : null,
        ));
    }
}

