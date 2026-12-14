<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\RecordGrnAction;
use App\Actions\Purchasing\ReverseGrnAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\ReverseGrnRequest;
use App\Http\Requests\Purchasing\StoreGrnRequest;
use App\Http\Resources\Purchasing\GrnResource;
use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\GrnPdfGenerator;
use App\Services\Purchasing\PurchasingExportCsvGenerator;
use App\Services\Purchasing\PurchasingScopedDocumentLookup;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class GrnController extends Controller
{
    private const VIEW_PERMISSIONS = ['purchasing.receive_grn', 'purchasing.verify_3way', 'inventory.receive_stock', 'inventory.view'];

    private const RECEIVE_PERMISSIONS = ['purchasing.receive_grn', 'inventory.receive_stock'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly RecordGrnAction $recordGrn,
        private readonly ReverseGrnAction $reverseGrn,
        private readonly GrnResource $resource,
        private readonly PurchasingScopedDocumentLookup $documentLookup,
        private readonly PurchasingExportCsvGenerator $csvGenerator,
        private readonly GrnPdfGenerator $pdfGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $ctx = $this->authorizeList($request);

        return $ctx instanceof JsonResponse ? $ctx : response()->json($this->resource->indexPayload($request, $ctx[0], $ctx[1]));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeList($request);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;

        return $this->csvGenerator->grnsResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function show(Request $request, string $grnId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindGrn($tenant, $actor, $grnId, self::VIEW_PERMISSIONS, false, false, GrnResource::relations());
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'goods_received_note', $grnId);
        }

        return response()->json($this->resource->detailPayload($resolved['grn'], $actor));
    }

    public function downloadPdf(Request $request, string $grnId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindGrn($tenant, $actor, $grnId, self::VIEW_PERMISSIONS, false, false);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'goods_received_note', $grnId);
        }

        $bytes = $this->pdfGenerator->generate($tenant, $resolved['grn']);
        $filename = A4PdfHelper::sanitizePdfFilename((string) $resolved['grn']->grn_number, 'grn');

        return response($bytes, Response::HTTP_OK, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename="'.$filename.'"']);
    }

    public function store(StoreGrnRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, self::RECEIVE_PERMISSIONS, isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'goods_received_note');
        }
        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->recordGrn->execute($tenant, $branch, $actor, $data, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->formatMutationGrn($result['grn']), 'cogs_variance_total' => $result['cogs_variance_total']], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'goods_received_note', (string) $data['purchase_order_id']);
    }

    public function reverse(ReverseGrnRequest $request, string $grnId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindGrn($tenant, $actor, $grnId, self::RECEIVE_PERMISSIONS, true, true);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'goods_received_note', $grnId);
        }
        /** @var Branch $branch */
        $branch = $resolved['branch'];
        $result = $this->reverseGrn->execute($tenant, $branch, $actor, $resolved['grn'], (string) $request->validated('reason'), $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->formatMutationGrn($result['grn']), 'reversal_journal_number' => $result['reversal_journal_number']])
            : $this->respondFailure($result, $request, $actor, 'goods_received_note', $resolved['grn']->id);
    }

    /** @return array{0: Tenant, 1: ?Branch}|JsonResponse */
    private function authorizeList(Request $request): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'goods_received_note');
        }

        return [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }
}
