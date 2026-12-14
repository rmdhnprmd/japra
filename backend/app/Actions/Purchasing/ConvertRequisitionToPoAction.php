<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequisition;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Converts an APPROVED Purchase Requisition into a DRAFT Purchase Order.
 */
final class ConvertRequisitionToPoAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly PurchaseOrderLinePreparer $poLinePreparer,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, requisition: PurchaseRequisition, po: PurchaseOrder}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PurchaseRequisition $pr,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        if ($block = $this->sodEngine->strictTaCreateBlocked($tenant, $actor)) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $block];
        }

        $supplier = Supplier::query()->where('tenant_id', $tenant->id)->find((string) $data['supplier_id']);
        if (! $supplier instanceof Supplier) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'SUPPLIER_NOT_FOUND', 'message' => 'Selected supplier was not found or has been deleted.'];
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $pr, $supplier, $data, $idempotencyKey, $ipAddress): array {
            $lockedPr = PurchaseRequisition::query()
                ->with('lines.product')
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($pr->id);

            if (! $lockedPr instanceof PurchaseRequisition) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'PR_NOT_FOUND', 'message' => 'Purchase Requisition not found.'];
            }
            if ($lockedPr->status !== 'APPROVED') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PR_NOT_CONVERTIBLE', 'message' => 'Only APPROVED Purchase Requisitions can be converted into a Purchase Order.'];
            }
            if ($lockedPr->lines->isEmpty()) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PR_EMPTY_LINES', 'message' => 'Purchase Requisition has no line items to convert.'];
            }

            $overrides = [];
            foreach ((array) ($data['lines'] ?? []) as $override) {
                if (! empty($override['pr_line_id'])) {
                    $overrides['line:'.(string) $override['pr_line_id']] = $override;
                } elseif (! empty($override['product_id'])) {
                    $overrides['product:'.(string) $override['product_id']] = $override;
                }
            }

            $poLineInputs = [];
            foreach ($lockedPr->lines as $prLine) {
                $override = $overrides['line:'.$prLine->id] ?? $overrides['product:'.$prLine->product_id] ?? [];
                $unitPrice = isset($override['unit_price'])
                    ? (float) $override['unit_price']
                    : (float) $prLine->estimated_unit_price;

                if ($unitPrice <= 0) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'UNIT_PRICE_REQUIRED',
                        'message' => sprintf('Unit price must be greater than zero for product [%s].', $prLine->product?->name ?? $prLine->product_id),
                    ];
                }

                $qty = isset($override['ordered_qty']) ? (float) $override['ordered_qty'] : (float) $prLine->qty_requested;
                $poLineInputs[] = [
                    'product_id' => $prLine->product_id,
                    'ordered_qty' => $qty,
                    'unit_price' => $unitPrice,
                    'tax_rate' => $override['tax_rate'] ?? null,
                    'notes' => $override['notes'] ?? $prLine->notes,
                ];
            }

            $preparedLines = $this->poLinePreparer->prepare($tenant->id, $poLineInputs);
            if (! $preparedLines['ok']) {
                return $preparedLines;
            }

            $po = PurchaseOrder::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $lockedPr->branch_id,
                'supplier_id' => $supplier->id,
                'purchase_requisition_id' => $lockedPr->id,
                'po_number' => $this->numberGenerator->next($tenant->id, 'purchase_orders', 'po_number', 'PO'),
                'status' => 'DRAFT',
                'total_amount' => number_format($preparedLines['total'], 4, '.', ''),
                'expected_delivery_date' => $data['expected_delivery_date'] ?? $lockedPr->needed_by_date?->toDateString(),
                'notes' => $data['notes'] ?? $lockedPr->notes,
                'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                'created_by' => $actor->id,
                'creator_signature' => $actor->signature_data_url,
                'creator_signed_at' => $actor->signature_data_url ? now() : null,
                'is_sample_data' => false,
            ]);

            $this->poLinePreparer->replace($tenant->id, $po->id, $preparedLines['rows']);

            $lockedPr->forceFill([
                'status' => 'CONVERTED',
                'converted_at' => now(),
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PURCHASE_REQUISITION_CONVERTED_TO_PO',
                targetType: 'purchase_requisition',
                targetId: $lockedPr->id,
                auditMetadata: [
                    'pr_number' => $lockedPr->pr_number,
                    'purchase_order_id' => $po->id,
                    'po_number' => $po->po_number,
                ],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'requisition' => $lockedPr->fresh(['branch', 'requester', 'approver', 'lines.product', 'lines.preferredSupplier', 'rfqs', 'purchaseOrders']),
                'po' => $po->load(['branch', 'supplier', 'creator', 'lines.product', 'purchaseRequisition:id,pr_number']),
            ];
        });
    }
}
