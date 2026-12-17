<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Accounting\CashFlowReportCsvGenerator;
use App\Services\Accounting\CashFlowReportPdfGenerator;
use App\Services\Accounting\CashFlowReportService;
use App\Services\Accounting\FinancialReportCsvGenerator;
use App\Services\Accounting\FinancialReportPdfGenerator;
use App\Services\Accounting\FinancialReportService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class FinancialReportController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly FinancialReportService $reports,
        private readonly FinancialReportPdfGenerator $pdfGenerator,
        private readonly FinancialReportCsvGenerator $csvGenerator,
        private readonly CashFlowReportService $cashFlowReports,
        private readonly CashFlowReportPdfGenerator $cashFlowPdfGenerator,
        private readonly CashFlowReportCsvGenerator $cashFlowCsvGenerator,
    ) {}

    public function trialBalance(Request $request): JsonResponse
    {
        $resolved = $this->authorizeAndValidateRange($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        return response()->json($this->reports->trialBalance(
            tenantId: $resolved['tenant']->id,
            branch: $resolved['branch'],
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        ));
    }

    public function trialBalancePdf(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeAndValidateRange($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $branch = $resolved['branch'];
        $branch?->loadMissing('businessUnit');
        $report = $this->reports->trialBalance(
            tenantId: $resolved['tenant']->id,
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        $bytes = $this->pdfGenerator->generateTrialBalance(
            tenant: $resolved['tenant'],
            branch: $branch,
            report: $report,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );
        $filename = $this->pdfGenerator->buildFilename(
            reportSlug: 'trial-balance',
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function trialBalanceCsv(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeAndValidateRange($request, ['finance.view', 'finance.export']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $branch = $resolved['branch'];
        $report = $this->reports->trialBalance(
            tenantId: $resolved['tenant']->id,
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        $csv = $this->csvGenerator->generateTrialBalance($report);
        $filename = $this->csvGenerator->buildFilename(
            reportSlug: 'trial-balance',
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function profitLoss(Request $request): JsonResponse
    {
        $resolved = $this->authorizeAndValidateRange($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        return response()->json($this->reports->profitAndLoss(
            tenantId: $resolved['tenant']->id,
            branch: $resolved['branch'],
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
            costCenterId: $resolved['cost_center_id'],
            departmentId: $resolved['department_id'],
            projectId: $resolved['project_id'],
        ));
    }

    public function profitLossPdf(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeAndValidateRange($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $branch = $resolved['branch'];
        $branch?->loadMissing('businessUnit');
        $report = $this->reports->profitAndLoss(
            tenantId: $resolved['tenant']->id,
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
            costCenterId: $resolved['cost_center_id'],
            departmentId: $resolved['department_id'],
            projectId: $resolved['project_id'],
        );

        $bytes = $this->pdfGenerator->generateProfitAndLoss(
            tenant: $resolved['tenant'],
            branch: $branch,
            report: $report,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );
        $filename = $this->pdfGenerator->buildFilename(
            reportSlug: 'profit-loss',
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function profitLossCsv(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeAndValidateRange($request, ['finance.view', 'finance.export']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $branch = $resolved['branch'];
        $report = $this->reports->profitAndLoss(
            tenantId: $resolved['tenant']->id,
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
            costCenterId: $resolved['cost_center_id'],
            departmentId: $resolved['department_id'],
            projectId: $resolved['project_id'],
        );

        $csv = $this->csvGenerator->generateProfitAndLoss($report);
        $filename = $this->csvGenerator->buildFilename(
            reportSlug: 'profit-loss',
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function balanceSheet(Request $request): JsonResponse
    {
        $resolved = $this->authorizeAndValidateAsOf($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        return response()->json($this->reports->balanceSheet(
            tenantId: $resolved['tenant']->id,
            branch: $resolved['branch'],
            asOfDate: $resolved['as_of_date'],
        ));
    }

    public function balanceSheetPdf(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeAndValidateAsOf($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $branch = $resolved['branch'];
        $branch?->loadMissing('businessUnit');
        $report = $this->reports->balanceSheet(
            tenantId: $resolved['tenant']->id,
            branch: $branch,
            asOfDate: $resolved['as_of_date'],
        );

        $bytes = $this->pdfGenerator->generateBalanceSheet(
            tenant: $resolved['tenant'],
            branch: $branch,
            report: $report,
            asOfDate: $resolved['as_of_date'],
        );
        $filename = $this->pdfGenerator->buildFilename(
            reportSlug: 'balance-sheet',
            branch: $branch,
            asOfDate: $resolved['as_of_date'],
        );

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function balanceSheetCsv(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeAndValidateAsOf($request, ['finance.view', 'finance.export']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $branch = $resolved['branch'];
        $report = $this->reports->balanceSheet(
            tenantId: $resolved['tenant']->id,
            branch: $branch,
            asOfDate: $resolved['as_of_date'],
        );

        $csv = $this->csvGenerator->generateBalanceSheet($report);
        $filename = $this->csvGenerator->buildFilename(
            reportSlug: 'balance-sheet',
            branch: $branch,
            asOfDate: $resolved['as_of_date'],
        );

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function cashFlow(Request $request): JsonResponse
    {
        $resolved = $this->authorizeAndValidateRange($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        return response()->json($this->cashFlowReports->generate(
            tenantId: $resolved['tenant']->id,
            branch: $resolved['branch'],
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        ));
    }

    public function cashFlowPdf(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeAndValidateRange($request);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $branch = $resolved['branch'];
        $branch?->loadMissing('businessUnit');
        $report = $this->cashFlowReports->generate(
            tenantId: $resolved['tenant']->id,
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        $bytes = $this->cashFlowPdfGenerator->generate(
            tenant: $resolved['tenant'],
            branch: $branch,
            report: $report,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );
        $filename = $this->cashFlowPdfGenerator->buildFilename(
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function cashFlowCsv(Request $request): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeAndValidateRange($request, ['finance.view', 'finance.export']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $branch = $resolved['branch'];
        $report = $this->cashFlowReports->generate(
            tenantId: $resolved['tenant']->id,
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        $csv = $this->cashFlowCsvGenerator->generate($report);
        $filename = $this->cashFlowCsvGenerator->buildFilename(
            branch: $branch,
            dateFrom: $resolved['date_from'],
            dateTo: $resolved['date_to'],
        );

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{tenant: Tenant, branch: ?Branch, date_from: ?string, date_to: ?string, cost_center_id: ?string, department_id: ?string, project_id: ?string}
     */
    private function authorizeAndValidateRange(Request $request, array $permissions = ['finance.view']): JsonResponse|array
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
            return $this->respondFailure($auth, $request, $actor, 'financial_report');
        }

        $validated = $request->validate([
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => $request->filled('date_from')
                ? ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from']
                : ['nullable', 'date_format:Y-m-d'],
            'cost_center_id' => ['nullable', 'uuid'],
            'department_id' => ['nullable', 'uuid'],
            'project_id' => ['nullable', 'uuid'],
        ]);

        return [
            'tenant' => $tenant,
            'branch' => $auth['branch'],
            'date_from' => isset($validated['date_from']) ? (string) $validated['date_from'] : null,
            'date_to' => isset($validated['date_to']) ? (string) $validated['date_to'] : null,
            'cost_center_id' => isset($validated['cost_center_id']) && $validated['cost_center_id'] !== '' ? (string) $validated['cost_center_id'] : null,
            'department_id' => isset($validated['department_id']) && $validated['department_id'] !== '' ? (string) $validated['department_id'] : null,
            'project_id' => isset($validated['project_id']) && $validated['project_id'] !== '' ? (string) $validated['project_id'] : null,
        ];
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{tenant: Tenant, branch: ?Branch, as_of_date: ?string}
     */
    private function authorizeAndValidateAsOf(Request $request, array $permissions = ['finance.view']): JsonResponse|array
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
            return $this->respondFailure($auth, $request, $actor, 'financial_report');
        }

        $validated = $request->validate([
            'as_of_date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        return [
            'tenant' => $tenant,
            'branch' => $auth['branch'],
            'as_of_date' => isset($validated['as_of_date']) ? (string) $validated['as_of_date'] : null,
        ];
    }
}
