<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\DispatchDeliveryOrderAction;
use App\Actions\Inventory\UpdateDeliveryOrderLogisticsAction;
use App\Actions\Sales\ManageCreditNoteAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\DispatchDeliveryOrderRequest;
use App\Http\Requests\Inventory\ReceiveSalesReturnRequest;
use App\Http\Requests\Inventory\UpdateDeliveryOrderLogisticsRequest;
use App\Http\Resources\Inventory\DeliveryOrderResource;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\DeliveryOrder;
use App\Models\Tenant;
use App\Services\Inventory\DeliveryOrderPdfGenerator;
use App\Services\Inventory\InventoryExportCsvGenerator;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class DeliveryOrderController extends Controller
{
    private const VIEW_PERMISSIONS = ['inventory.view', 'inventory.dispatch_outbound', 'inventory.receive_stock'];

    private const DISPATCH_PERMISSIONS = ['inventory.dispatch_outbound'];

    private const RECEIVE_RETURN_PERMISSIONS = ['inventory.receive_stock'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly DispatchDeliveryOrderAction $dispatchAction,
        private readonly UpdateDeliveryOrderLogisticsAction $updateLogisticsAction,
        private readonly ManageCreditNoteAction $creditNoteAction,
        private readonly DeliveryOrderPdfGenerator $pdfGenerator,
        private readonly DeliveryOrderResource $resource,
        private readonly InventoryExportCsvGenerator $csvGenerator,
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

        return $this->csvGenerator->deliveryOrdersResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    /** @return array{0: Tenant, 1: ?Branch}|JsonResponse */
    private function authorizeList(Request $request): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'delivery_order');
        }

        return [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }

    public function show(Request $request, string $deliveryOrderId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $do = $this->findDeliveryOrder($tenant, $deliveryOrderId, DeliveryOrderResource::detailRelations());
        if (! $do instanceof DeliveryOrder) {
            return $this->deliveryOrderNotFound();
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $do->branch_id,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'delivery_order', $do->id);
        }

        return response()->json($this->resource->detailPayload($do, $actor, $tenant));
    }

    public function dispatch(DispatchDeliveryOrderRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::DISPATCH_PERMISSIONS,
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'delivery_order');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->dispatchAction->execute(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $data,
            idempotencyKey: $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null,
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            if (isset($result['conflicts'])) {
                return response()->json([
                    'error' => $result['error'],
                    'message' => $result['message'],
                    'conflicts' => $result['conflicts'],
                ], $result['status']);
            }

            return $this->respondFailure($result, $request, $actor, 'delivery_order');
        }

        return response()->json([
            'data' => $result['delivery_order'],
            'cogs_total' => $result['cogs_total'],
        ], Response::HTTP_CREATED);
    }

    public function updateLogistics(UpdateDeliveryOrderLogisticsRequest $request, string $deliveryOrderId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $do = $this->findDeliveryOrder($tenant, $deliveryOrderId);
        if (! $do instanceof DeliveryOrder) {
            return $this->deliveryOrderNotFound();
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::DISPATCH_PERMISSIONS,
            requestedBranchId: $do->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'delivery_order', $do->id);
        }

        $result = $this->updateLogisticsAction->execute(
            tenant: $tenant,
            actor: $actor,
            deliveryOrder: $do,
            data: $request->validated(),
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'delivery_order', $do->id);
        }

        return response()->json([
            'data' => $this->resource->formatDeliveryOrder($result['delivery_order']),
        ]);
    }

    public function downloadPdf(Request $request, string $deliveryOrderId): Response|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $do = $this->findDeliveryOrder($tenant, $deliveryOrderId);
        if (! $do instanceof DeliveryOrder) {
            return $this->deliveryOrderNotFound();
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $do->branch_id,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'delivery_order', $do->id);
        }

        $format = DeliveryOrderPdfGenerator::normalizeFormat((string) $request->query('format', DeliveryOrderPdfGenerator::FORMAT_A4));
        $bytes = $this->pdfGenerator->generate($tenant, $do, $format);
        $baseName = $format === DeliveryOrderPdfGenerator::FORMAT_DOT_MATRIX
            ? $do->do_number.'-dot-matrix'
            : $do->do_number;
        $filename = A4PdfHelper::sanitizePdfFilename($baseName, 'delivery-order');

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function receiveReturn(ReceiveSalesReturnRequest $request, string $creditNoteId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($creditNoteId)) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $cn = CreditNote::query()->where('tenant_id', $tenant->id)->find($creditNoteId);
        if (! $cn instanceof CreditNote) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::RECEIVE_RETURN_PERMISSIONS,
            requestedBranchId: $cn->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note', $cn->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->creditNoteAction->receiveReturn($tenant, $branch, $actor, $cn, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'credit_note', $cn->id);
        }

        return response()->json(['data' => $result['credit_note']]);
    }

    /** @param list<string> $with */
    private function findDeliveryOrder(Tenant $tenant, string $deliveryOrderId, array $with = []): ?DeliveryOrder
    {
        if (! Uuid::isValid($deliveryOrderId)) {
            return null;
        }

        return DeliveryOrder::query()
            ->where('tenant_id', $tenant->id)
            ->when($with !== [], static fn ($query) => $query->with($with))
            ->find($deliveryOrderId);
    }

    private function deliveryOrderNotFound(): JsonResponse
    {
        return response()->json(['error' => 'DO_NOT_FOUND', 'message' => 'Delivery Order not found.'], Response::HTTP_NOT_FOUND);
    }
}
