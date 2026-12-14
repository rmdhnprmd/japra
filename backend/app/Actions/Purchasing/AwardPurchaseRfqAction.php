<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequisition;
use App\Models\PurchaseRfq;
use App\Models\PurchaseRfqVendor;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Awards an OPEN/EVALUATING RFQ to a quoted vendor and generates a DRAFT Purchase Order.
 */
final class AwardPurchaseRfqAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly PurchaseOrderLinePreparer $poLinePreparer,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, rfq: PurchaseRfq, po: PurchaseOrder}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PurchaseRfq $rfq,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        if ($block = $this->sodEngine->strictTaCreateBlocked($tenant, $actor)) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $block];
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $rfq, $data, $idempotencyKey, $ipAddress): array {
            $lockedRfq = PurchaseRfq::query()
                ->with(['lines.product'])
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($rfq->id);

            if (! $lockedRfq instanceof PurchaseRfq) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'RFQ_NOT_FOUND', 'message' => 'Request for Quotation not found.'];
            }
            if ($lockedRfq->status === 'AWARDED' || $lockedRfq->awarded_purchase_order_id !== null) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_ALREADY_AWARDED', 'message' => 'This RFQ has already been awarded.'];
            }
            if (! in_array($lockedRfq->status, ['OPEN', 'EVALUATING'], true)) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_NOT_AWARDABLE', 'message' => 'Only OPEN or EVALUATING RFQs can be awarded.'];
            }

            $vendor = PurchaseRfqVendor::query()
                ->with('lineQuotes')
                ->where('tenant_id', $tenant->id)
                ->where('purchase_rfq_id', $lockedRfq->id)
                ->where('supplier_id', (string) $data['supplier_id'])
                ->lockForUpdate()
                ->first();

            if (! $vendor instanceof PurchaseRfqVendor) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_VENDOR_NOT_INVITED', 'message' => 'Selected supplier was not invited to this RFQ.'];
            }
            if ($vendor->quote_status !== 'QUOTED') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_VENDOR_NOT_QUOTED', 'message' => 'Selected supplier must have an active QUOTED bid before award.'];
            }

            $quotesByLine = $vendor->lineQuotes->keyBy('purchase_rfq_line_id');
            $poLineInputs = [];
            foreach ($lockedRfq->lines as $rfqLine) {
                $quote = $quotesByLine->get($rfqLine->id);
                if ($quote === null || (float) $quote->quoted_unit_price <= 0) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'RFQ_QUOTE_INCOMPLETE',
                        'message' => sprintf('Winning vendor quote must include unit price > 0 for [%s].', $rfqLine->product?->name ?? $rfqLine->product_id),
                    ];
                }

                $poLineInputs[] = [
                    'product_id' => $rfqLine->product_id,
                    'ordered_qty' => (float) $rfqLine->qty_requested,
                    'unit_price' => (float) $quote->quoted_unit_price,
                    'notes' => $quote->notes ?? $rfqLine->notes,
                ];
            }

            $preparedLines = $this->poLinePreparer->prepare($tenant->id, $poLineInputs);
            if (! $preparedLines['ok']) {
                return $preparedLines;
            }

            $po = PurchaseOrder::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $lockedRfq->branch_id,
                'supplier_id' => $vendor->supplier_id,
                'purchase_requisition_id' => $lockedRfq->purchase_requisition_id,
                'purchase_rfq_id' => $lockedRfq->id,
                'po_number' => $this->numberGenerator->next($tenant->id, 'purchase_orders', 'po_number', 'PO'),
                'status' => 'DRAFT',
                'total_amount' => number_format($preparedLines['total'], 4, '.', ''),
                'expected_delivery_date' => $data['expected_delivery_date'] ?? null,
                'notes' => $data['notes'] ?? $lockedRfq->notes,
                'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                'created_by' => $actor->id,
                'creator_signature' => $actor->signature_data_url,
                'creator_signed_at' => $actor->signature_data_url ? now() : null,
                'is_sample_data' => false,
            ]);

            $this->poLinePreparer->replace($tenant->id, $po->id, $preparedLines['rows']);

            $vendor->forceFill(['quote_status' => 'AWARDED'])->save();

            $lockedRfq->forceFill([
                'status' => 'AWARDED',
                'awarded_supplier_id' => $vendor->supplier_id,
                'awarded_purchase_order_id' => $po->id,
                'awarded_by' => $actor->id,
                'awarded_at' => now(),
                'award_reason' => isset($data['award_reason']) && trim((string) $data['award_reason']) !== '' ? trim((string) $data['award_reason']) : null,
            ])->save();

            if ($lockedRfq->purchase_requisition_id !== null) {
                $linkedPr = PurchaseRequisition::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($lockedRfq->purchase_requisition_id);
                if ($linkedPr instanceof PurchaseRequisition && $linkedPr->status === 'APPROVED') {
                    $linkedPr->forceFill(['status' => 'CONVERTED', 'converted_at' => now()])->save();
                }
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PURCHASE_RFQ_AWARDED',
                targetType: 'purchase_rfq',
                targetId: $lockedRfq->id,
                auditMetadata: [
                    'rfq_number' => $lockedRfq->rfq_number,
                    'awarded_supplier_id' => $vendor->supplier_id,
                    'awarded_purchase_order_id' => $po->id,
                    'po_number' => $po->po_number,
                ],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'rfq' => $lockedRfq->fresh(['branch', 'purchaseRequisition', 'creator', 'awardedSupplier', 'awardedPurchaseOrder', 'awardedBy', 'lines.product', 'vendors.supplier', 'vendors.lineQuotes']),
                'po' => $po->load(['branch', 'supplier', 'creator', 'lines.product', 'purchaseRequisition:id,pr_number', 'purchaseRfq:id,rfq_number']),
            ];
        });
    }
}
