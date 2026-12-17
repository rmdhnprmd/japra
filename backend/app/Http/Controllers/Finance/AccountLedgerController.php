<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\Tenant;
use App\Services\Accounting\AccountLedgerCsvGenerator;
use App\Services\Accounting\AccountLedgerPdfGenerator;
use App\Services\Accounting\AccountLedgerService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class AccountLedgerController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly AccountLedgerService $ledgerService,
        private readonly AccountLedgerCsvGenerator $csvGenerator,
        private readonly AccountLedgerPdfGenerator $pdfGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $ctx = $this->authorizeAndResolve($request, ['finance.view']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        return response()->json($this->ledgerService->generate(
            tenantId: $ctx['tenant']->id,
            account: $ctx['account'],
            branch: $ctx['branch'],
            dateFrom: $ctx['date_from'],
            dateTo: $ctx['date_to'],
            sourceType: $ctx['source_type'],
            costCenterId: $ctx['cost_center_id'],
            departmentId: $ctx['department_id'],
            projectId: $ctx['project_id'],
        ));
    }

    public function csv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeAndResolve($request, ['finance.view', 'finance.export']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $report = $this->ledgerService->generate(
            tenantId: $ctx['tenant']->id,
            account: $ctx['account'],
            branch: $ctx['branch'],
            dateFrom: $ctx['date_from'],
            dateTo: $ctx['date_to'],
            sourceType: $ctx['source_type'],
            costCenterId: $ctx['cost_center_id'],
            departmentId: $ctx['department_id'],
            projectId: $ctx['project_id'],
        );

        $csv = $this->csvGenerator->generate($report);
        $filename = $this->csvGenerator->buildFilename(
            coaCode: (string) $ctx['account']->code,
            branch: $ctx['branch'],
            dateFrom: $ctx['date_from'],
            dateTo: $ctx['date_to'],
        );

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function pdf(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeAndResolve($request, ['finance.view']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $branch = $ctx['branch'];
        $branch?->loadMissing('businessUnit');
        $report = $this->ledgerService->generate(
            tenantId: $ctx['tenant']->id,
            account: $ctx['account'],
            branch: $branch,
            dateFrom: $ctx['date_from'],
            dateTo: $ctx['date_to'],
            sourceType: $ctx['source_type'],
            costCenterId: $ctx['cost_center_id'],
            departmentId: $ctx['department_id'],
            projectId: $ctx['project_id'],
        );

        $bytes = $this->pdfGenerator->generate(
            tenant: $ctx['tenant'],
            branch: $branch,
            report: $report,
            dateFrom: $ctx['date_from'],
            dateTo: $ctx['date_to'],
        );
        $filename = $this->pdfGenerator->buildFilename(
            coaCode: (string) $ctx['account']->code,
            branch: $branch,
            dateFrom: $ctx['date_from'],
            dateTo: $ctx['date_to'],
        );

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{tenant: Tenant, branch: ?Branch, account: ChartOfAccount, date_from: ?string, date_to: ?string, source_type: ?string, cost_center_id: ?string, department_id: ?string, project_id: ?string}
     */
    private function authorizeAndResolve(Request $request, array $permissions): JsonResponse|array
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $permissions,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'account_ledger');
        }

        $validated = $request->validate([
            'coa_id' => ['required', 'uuid'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => $request->filled('date_from')
                ? ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from']
                : ['nullable', 'date_format:Y-m-d'],
            'source_type' => ['nullable', 'string', 'max:50'],
            'cost_center_id' => ['nullable', 'uuid'],
            'department_id' => ['nullable', 'uuid'],
            'project_id' => ['nullable', 'uuid'],
        ]);

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $account = ChartOfAccount::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static function ($q) use ($branch): void {
                $q->where(static function ($sub) use ($branch): void {
                    $sub->whereNull('branch_id')->orWhere('branch_id', $branch->id);
                });
            })
            ->find((string) $validated['coa_id']);

        if (! $account instanceof ChartOfAccount) {
            return response()->json([
                'error' => 'COA_NOT_FOUND',
                'message' => 'Chart of Account was not found in the selected scope.',
            ], Response::HTTP_NOT_FOUND);
        }

        return [
            'tenant' => $tenant,
            'branch' => $branch,
            'account' => $account,
            'date_from' => isset($validated['date_from']) ? (string) $validated['date_from'] : null,
            'date_to' => isset($validated['date_to']) ? (string) $validated['date_to'] : null,
            'source_type' => isset($validated['source_type']) ? (string) $validated['source_type'] : null,
            'cost_center_id' => isset($validated['cost_center_id']) && $validated['cost_center_id'] !== '' ? (string) $validated['cost_center_id'] : null,
            'department_id' => isset($validated['department_id']) && $validated['department_id'] !== '' ? (string) $validated['department_id'] : null,
            'project_id' => isset($validated['project_id']) && $validated['project_id'] !== '' ? (string) $validated['project_id'] : null,
        ];
    }
}
