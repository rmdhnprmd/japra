<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManagePurchaseOrderAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\CreatePurchaseOrderWhatsappLinkRequest;
use App\Http\Requests\Purchasing\SendPurchaseOrderEmailRequest;
use App\Http\Requests\Purchasing\StorePurchaseOrderRequest;
use App\Http\Requests\Purchasing\UpdatePurchaseOrderRequest;
use App\Models\Branch;
use App\Models\GoodsReceivedNoteLine;
use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Services\Purchasing\PurchasingDocumentTraceService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class PurchaseOrderController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManagePurchaseOrderAction $managePo,
        private readonly BrandIdentityResolver $brandResolver,
        private readonly PurchasingDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order');
        }

        $branch = $auth['branch'];
        $statusFilter = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        if ($statusFilter === 'ALL') {
            $statusFilter = null;
        }
        $receivableOnly = filter_var($request->query('receivable_only', false), FILTER_VALIDATE_BOOLEAN);

        $orders = PurchaseOrder::query()
            ->with($this->orderRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter))
            ->when($receivableOnly, static fn ($q) => $q->whereIn('status', ['APPROVED', 'PARTIALLY_RECEIVED']))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        $lineIds = $orders->flatMap(static fn (PurchaseOrder $po) => $po->lines->pluck('id'))->all();
        $damagedByLine = $this->loadDamagedByLine($tenant->id, $lineIds);

        return response()->json([
            'data' => $orders->map(fn (PurchaseOrder $po): array => $this->formatOrder($po, $tenant, $damagedByLine))->values()->all(),
        ]);
    }

    public function show(Request $request, string $poId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order', $poId);
        }

        $branch = $auth['branch'];
        $po = PurchaseOrder::query()
            ->with($this->orderRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->find($poId);

        if (! $po instanceof PurchaseOrder) {
            return response()->json(['error' => 'PO_NOT_FOUND', 'message' => 'Purchase order not found.'], Response::HTTP_NOT_FOUND);
        }

        $lineIds = $po->lines->pluck('id')->all();
        $damagedByLine = $this->loadDamagedByLine($tenant->id, $lineIds);

        return response()->json([
            'data' => [
                ...$this->formatOrder($po, $tenant, $damagedByLine),
                'trace' => $this->traceService->forPurchaseOrder($po, $actor),
                'audit_timeline' => $this->auditTimelineLoader->loadForSubject(
                    $tenant->id,
                    ['PO', 'PURCHASE_ORDER'],
                    $po->id,
                ),
            ],
        ]);
    }

    /** @return list<string> */
    private function orderRelations(): array
    {
        return [
            'branch:id,business_unit_id,code,name,address,phone_number',
            'branch.businessUnit:id,name,brand_name,logo_data_url',
            'supplier:id,code,name,contact_email,phone_number,tax_id_npwp,payment_terms_days',
            'creator:id,full_name,signature_data_url',
            'creator.roles:id,code,name,base_built_in_code',
            'approver:id,full_name,signature_data_url',
            'approver.roles:id,code,name,base_built_in_code',
            'lines.product:id,sku,name,base_uom',
        ];
    }

    /**
     * @param  list<string>  $lineIds
     * @return array<string, float|int|string>
     */
    private function loadDamagedByLine(string $tenantId, array $lineIds): array
    {
        if ($lineIds === []) {
            return [];
        }

        return GoodsReceivedNoteLine::query()
            ->join('goods_received_notes as grn', 'grn.id', '=', 'goods_received_note_lines.goods_received_note_id')
            ->where('goods_received_note_lines.tenant_id', $tenantId)
            ->where('grn.status', 'POSTED')
            ->whereIn('goods_received_note_lines.purchase_order_line_id', $lineIds)
            ->groupBy('goods_received_note_lines.purchase_order_line_id')
            ->selectRaw('goods_received_note_lines.purchase_order_line_id, COALESCE(SUM(goods_received_note_lines.damaged_qty), 0) as damaged_total')
            ->pluck('damaged_total', 'purchase_order_line_id')
            ->all();
    }

    /**
     * @param  array<string, float|int|string>  $damagedByLine
     * @return array<string, mixed>
     */
    private function formatOrder(PurchaseOrder $po, Tenant $tenant, array $damagedByLine): array
    {
        $brand = $this->brandResolver->resolve($tenant, $po->branch?->businessUnit, $po->branch);

        return [
            'id' => $po->id,
            'branch_id' => $po->branch_id,
            'branch_code' => $po->branch?->code,
            'branch_name' => $po->branch?->name,
            'branch_address' => $po->branch?->address,
            'branch_phone' => $po->branch?->phone_number,
            'brand_name' => $brand['brand_name'],
            'legal_name' => $brand['legal_name'],
            'show_legal_subtitle' => $brand['show_legal_subtitle'],
            'logo_data_url' => $brand['logo_data_url'],
            'supplier_id' => $po->supplier_id,
            'supplier_code' => $po->supplier?->code,
            'supplier_name' => $po->supplier?->name,
            'supplier_email' => $po->supplier?->contact_email,
            'supplier_phone' => $po->supplier?->phone_number,
            'supplier_npwp' => $po->supplier?->tax_id_npwp,
            'supplier_payment_terms_days' => $po->supplier?->payment_terms_days,
            'po_number' => $po->po_number,
            'status' => $po->status,
            'total_amount' => (float) $po->total_amount,
            'expected_delivery_date' => $po->expected_delivery_date?->toDateString(),
            'notes' => $po->notes,
            'created_by' => $po->created_by,
            'created_by_name' => $po->creator?->full_name,
            'created_by_role_label' => PermissionCatalog::primaryShortRoleLabelForUser($po->creator),
            'creator_signature' => $po->creator_signature ?: ($po->status === 'DRAFT' ? $po->creator?->signature_data_url : null),
            'creator_signed_at' => $po->creator_signed_at?->toIso8601String(),
            'approved_by_name' => $po->approver?->full_name,
            'approved_by_role_label' => PermissionCatalog::primaryShortRoleLabelForUser($po->approver),
            'approver_signature' => $po->approver_signature ?: (! in_array($po->status, ['DRAFT', 'PENDING_APPROVAL', 'CANCELLED'], true) ? $po->approver?->signature_data_url : null),
            'approved_at' => $po->approved_at?->toIso8601String(),
            'submitted_at' => $po->submitted_at?->toIso8601String(),
            'last_emailed_at' => $po->last_emailed_at?->toIso8601String(),
            'last_emailed_to' => $po->last_emailed_to,
            'last_whatsapp_sent_at' => $po->last_whatsapp_sent_at?->toIso8601String(),
            'last_whatsapp_sent_to' => $po->last_whatsapp_sent_to,
            'created_at' => $po->created_at?->toIso8601String(),
            'lines' => $po->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'uom_name' => $l->uom_name,
                'conversion_to_base' => (float) $l->conversion_to_base,
                'ordered_qty' => (float) $l->ordered_qty,
                'received_qty' => (float) $l->received_qty,
                'damaged_qty' => (float) ($damagedByLine[$l->id] ?? 0.0),
                'remaining_qty' => max(0.0, round((float) $l->ordered_qty - (float) $l->received_qty, 4)),
                'unit_price' => (float) $l->unit_price,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }

    /** @return array<string, mixed> */
    private function formatMutationOrder(PurchaseOrder $po, Tenant $tenant): array
    {
        $po->load($this->orderRelations());
        $lineIds = $po->lines->pluck('id')->all();
        $damagedByLine = $this->loadDamagedByLine($tenant->id, $lineIds);

        return $this->formatOrder($po, $tenant, $damagedByLine);
    }

    public function store(StorePurchaseOrderRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->managePo->create(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $data,
            idempotencyKey: $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null,
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order');
        }

        return response()->json(['data' => $this->formatMutationOrder($result['po'], $tenant)], Response::HTTP_CREATED);
    }

    public function update(UpdatePurchaseOrderRequest $request, string $poId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $po = PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($poId);
        if (! $po instanceof PurchaseOrder) {
            return response()->json(['error' => 'PO_NOT_FOUND', 'message' => 'Purchase Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: $po->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order', $po->id);
        }

        $result = $this->managePo->updateDraft($tenant, $actor, $po, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $po->id);
        }

        return response()->json(['data' => $this->formatMutationOrder($result['po'], $tenant)]);
    }

    public function submit(Request $request, string $poId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $po = PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($poId);
        if (! $po instanceof PurchaseOrder) {
            return response()->json(['error' => 'PO_NOT_FOUND', 'message' => 'Purchase Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: $po->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order', $po->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->managePo->submit($tenant, $branch, $actor, $po, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $po->id);
        }

        return response()->json([
            'data' => $this->formatMutationOrder($result['po'], $tenant),
            'approval_item_id' => $result['approval_item']->id,
        ]);
    }

    public function cancel(Request $request, string $poId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $po = PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($poId);
        if (! $po instanceof PurchaseOrder) {
            return response()->json(['error' => 'PO_NOT_FOUND', 'message' => 'Purchase Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: $po->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order', $po->id);
        }

        $result = $this->managePo->cancel($tenant, $actor, $po, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $po->id);
        }

        return response()->json(['data' => $this->formatMutationOrder($result['po'], $tenant)]);
    }

    public function downloadPdf(Request $request, string $poId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $po = PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($poId);
        if (! $po instanceof PurchaseOrder) {
            return response()->json(['error' => 'PO_NOT_FOUND', 'message' => 'Purchase Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way'],
            requestedBranchId: $po->branch_id,
            isMutation: false,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order', $po->id);
        }

        $result = $this->managePo->generatePdf($tenant, $po);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $po->id);
        }

        return response($result['bytes'], Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"',
        ]);
    }

    public function sendEmail(SendPurchaseOrderEmailRequest $request, string $poId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $po = PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($poId);
        if (! $po instanceof PurchaseOrder) {
            return response()->json(['error' => 'PO_NOT_FOUND', 'message' => 'Purchase Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: $po->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order', $po->id);
        }

        $result = $this->managePo->sendEmail($tenant, $actor, $po, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $po->id);
        }

        return response()->json([
            'data' => $this->formatMutationOrder($result['po'], $tenant),
            'recipient_email' => $result['recipient_email'],
        ]);
    }

    public function createWhatsappLink(CreatePurchaseOrderWhatsappLinkRequest $request, string $poId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $po = PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($poId);
        if (! $po instanceof PurchaseOrder) {
            return response()->json(['error' => 'PO_NOT_FOUND', 'message' => 'Purchase Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: $po->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order', $po->id);
        }

        $result = $this->managePo->createWhatsappLink($tenant, $actor, $po, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $po->id);
        }

        return response()->json([
            'data' => $this->formatMutationOrder($result['po'], $tenant),
            'signed_pdf_url' => $result['signed_pdf_url'],
            'expires_at' => $result['expires_at'],
            'whatsapp_url' => $result['whatsapp_url'],
            'message_text' => $result['message_text'],
            'recipient_phone' => $result['recipient_phone'],
            'filename' => $result['filename'],
        ]);
    }
}
