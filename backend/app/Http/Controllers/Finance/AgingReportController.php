<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Accounting\AgingReportCsvGenerator;
use App\Services\Accounting\AgingReportPdfGenerator;
use App\Services\Accounting\AgingReportService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class AgingReportController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly AgingReportService $agingService,
        private readonly AgingReportCsvGenerator $csvGenerator,
        private readonly AgingReportPdfGenerator $pdfGenerator,
    ) {}

    public function arAging(Request $request): JsonResponse
    {
        $ctx = $this->authorizeAndValidate($request, ['finance.view']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        return response()->json($this->agingService->arAging(
            tenantId: $ctx['tenant']->id,
            branch: $ctx['branch'],
            asOfDate: $ctx['as_of_date'],
        ));
    }

    public function arAgingCsv(Request $request): HttpResponse|JsonResponse
    {
        return $this->exportCsv($request, 'ar-aging', fn (array $ctx) => $this->agingService->arAging(
            tenantId: $ctx['tenant']->id,
            branch: $ctx['branch'],
            asOfDate: $ctx['as_of_date'],
        ));
    }

    public function arAgingPdf(Request $request): HttpResponse|JsonResponse
    {
        return $this->exportPdf($request, 'ar-aging', fn (array $ctx) => $this->agingService->arAging(
            tenantId: $ctx['tenant']->id,
            branch: $ctx['branch'],
            asOfDate: $ctx['as_of_date'],
        ));
    }

    public function apAging(Request $request): JsonResponse
    {
        $ctx = $this->authorizeAndValidate($request, ['finance.view']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        return response()->json($this->agingService->apAging(
            tenantId: $ctx['tenant']->id,
            branch: $ctx['branch'],
            asOfDate: $ctx['as_of_date'],
        ));
    }

    public function apAgingCsv(Request $request): HttpResponse|JsonResponse
    {
        return $this->exportCsv($request, 'ap-aging', fn (array $ctx) => $this->agingService->apAging(
            tenantId: $ctx['tenant']->id,
            branch: $ctx['branch'],
            asOfDate: $ctx['as_of_date'],
        ));
    }

    public function apAgingPdf(Request $request): HttpResponse|JsonResponse
    {
        return $this->exportPdf($request, 'ap-aging', fn (array $ctx) => $this->agingService->apAging(
            tenantId: $ctx['tenant']->id,
            branch: $ctx['branch'],
            asOfDate: $ctx['as_of_date'],
        ));
    }

    /**
     * @param  callable(array{tenant: Tenant, branch: ?Branch, as_of_date: ?string}): array<string, mixed>  $loader
     */
    private function exportCsv(Request $request, string $slug, callable $loader): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeAndValidate($request, ['finance.view', 'finance.export']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $report = $loader($ctx);
        $csv = $this->csvGenerator->generate($report);
        $filename = $this->csvGenerator->buildFilename($slug, $ctx['branch'], (string) ($report['as_of_date'] ?? $ctx['as_of_date'] ?? ''));

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    /**
     * @param  callable(array{tenant: Tenant, branch: ?Branch, as_of_date: ?string}): array<string, mixed>  $loader
     */
    private function exportPdf(Request $request, string $slug, callable $loader): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeAndValidate($request, ['finance.view']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $branch = $ctx['branch'];
        $branch?->loadMissing('businessUnit');
        $report = $loader($ctx);
        $bytes = $this->pdfGenerator->generate($ctx['tenant'], $branch, $report, $ctx['as_of_date']);
        $filename = $this->pdfGenerator->buildFilename($slug, $branch, (string) ($report['as_of_date'] ?? $ctx['as_of_date'] ?? ''));

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{tenant: Tenant, branch: ?Branch, as_of_date: ?string}
     */
    private function authorizeAndValidate(Request $request, array $permissions): JsonResponse|array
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
            return $this->respondFailure($auth, $request, $actor, 'aging_report');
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
