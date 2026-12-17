<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Inventory\InventoryExportCsvGenerator;
use App\Services\Inventory\InventoryValuationPdfGenerator;
use App\Services\Inventory\InventoryValuationReportService;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;

final class InventoryReportController extends Controller
{
    private const VIEW_PERMISSIONS = ['inventory.view', 'finance.view'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly InventoryValuationReportService $reportService,
        private readonly InventoryExportCsvGenerator $csvGenerator,
        private readonly InventoryValuationPdfGenerator $pdfGenerator,
    ) {}

    public function valuation(Request $request): JsonResponse
    {
        $ctx = $this->authorize($request, self::VIEW_PERMISSIONS);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;
        $asOfDate = $this->resolveAsOfDate($request);

        return response()->json($this->reportService->valuationAsOf($tenant, $branch, $asOfDate, [
            'q' => $request->query('q'),
            'category_id' => $request->query('category_id'),
            'page' => (int) $request->query('page', 1),
            'per_page' => (int) $request->query('per_page', 25),
        ]));
    }

    public function exportValuationCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorize($request, [...self::VIEW_PERMISSIONS, 'inventory.export']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;
        $asOfDate = $this->resolveAsOfDate($request);

        $report = $this->reportService->valuationAsOf($tenant, $branch, $asOfDate, [
            'q' => $request->query('q'),
            'category_id' => $request->query('category_id'),
            'page' => 1,
            'per_page' => 5000,
        ]);

        return $this->csvGenerator->valuationResponse($report['data'], $branch, $asOfDate->toDateString());
    }

    public function downloadValuationPdf(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorize($request, self::VIEW_PERMISSIONS);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;
        $asOfDate = $this->resolveAsOfDate($request);

        $report = $this->reportService->valuationAsOf($tenant, $branch, $asOfDate, [
            'q' => $request->query('q'),
            'category_id' => $request->query('category_id'),
            'page' => 1,
            'per_page' => 5000,
        ]);

        $bytes = $this->pdfGenerator->generate($tenant, $branch, $report);
        $filename = A4PdfHelper::sanitizePdfFilename('inventory-valuation-'.$asOfDate->toDateString(), 'inventory-valuation');

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function aging(Request $request): JsonResponse
    {
        $ctx = $this->authorize($request, self::VIEW_PERMISSIONS);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;
        $asOfDate = $this->resolveAsOfDate($request);

        return response()->json($this->reportService->stockAging($tenant, $branch, $asOfDate, [
            'q' => $request->query('q'),
            'bucket' => $request->query('bucket'),
            'page' => (int) $request->query('page', 1),
            'per_page' => (int) $request->query('per_page', 25),
        ]));
    }

    public function exportAgingCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorize($request, [...self::VIEW_PERMISSIONS, 'inventory.export']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;
        $asOfDate = $this->resolveAsOfDate($request);

        $report = $this->reportService->stockAging($tenant, $branch, $asOfDate, [
            'q' => $request->query('q'),
            'bucket' => $request->query('bucket'),
            'page' => 1,
            'per_page' => 5000,
        ]);

        return $this->csvGenerator->agingResponse($report['data'], $branch, $asOfDate->toDateString());
    }

    /**
     * @param  list<string>  $permissions
     * @return array{0: Tenant, 1: ?Branch}|JsonResponse
     */
    private function authorize(Request $request, array $permissions): array|JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'inventory_reports');
        }

        return [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }

    private function resolveAsOfDate(Request $request): Carbon
    {
        $raw = trim((string) $request->query('as_of_date', ''));
        if ($raw === '') {
            return Carbon::today();
        }

        return Carbon::parse($raw)->startOfDay();
    }
}
