<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Branch;
use App\Models\Product;
use App\Models\ProductUom;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Purchase Order drafts and submission into the multi-tier Approval Inbox (PRD 21 §2).
 */
final class ManagePurchaseOrderAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): PurchaseOrder {
        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $idempotencyKey, $ipAddress): PurchaseOrder {
            $po = PurchaseOrder::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'supplier_id' => $data['supplier_id'],
                'po_number' => $this->numberGenerator->next($tenant->id, 'purchase_orders', 'po_number', 'PO'),
                'status' => 'DRAFT',
                'total_amount' => '0.0000',
                'expected_delivery_date' => $data['expected_delivery_date'] ?? null,
                'notes' => $data['notes'] ?? null,
                'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $totalAmount = $this->replaceLines($tenant->id, $po->id, $data['lines']);
            $po->forceFill(['total_amount' => number_format($totalAmount, 4, '.', '')])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_CREATED',
                targetType: 'purchase_order',
                targetId: $po->id,
                auditMetadata: ['po_number' => $po->po_number, 'total_amount' => $totalAmount],
                ipAddress: $ipAddress,
            );

            return $po->load(['branch', 'supplier', 'creator', 'lines.product']);
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, PurchaseOrder $po, array $data, ?string $ipAddress = null): array
    {
        if ($po->status !== 'DRAFT') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PO_NOT_EDITABLE',
                'message' => 'Only DRAFT Purchase Orders can be modified.',
            ];
        }

        DB::transaction(function () use ($tenant, $actor, $po, $data, $ipAddress): void {
            $updates = [];
            if (array_key_exists('supplier_id', $data)) {
                $updates['supplier_id'] = $data['supplier_id'];
            }
            if (array_key_exists('expected_delivery_date', $data)) {
                $updates['expected_delivery_date'] = $data['expected_delivery_date'];
            }
            if (array_key_exists('notes', $data)) {
                $updates['notes'] = $data['notes'];
            }
            if (isset($data['lines']) && is_array($data['lines'])) {
                $totalAmount = $this->replaceLines($tenant->id, $po->id, $data['lines']);
                $updates['total_amount'] = number_format($totalAmount, 4, '.', '');
            }

            if ($updates !== []) {
                $po->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $po->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_UPDATED',
                targetType: 'purchase_order',
                targetId: $po->id,
                auditMetadata: ['po_number' => $po->po_number],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'po' => $po->fresh(['branch', 'supplier', 'creator', 'lines.product'])];
    }

    /**
     * @return array{ok: true, po: PurchaseOrder, approval_item: \App\Models\ApprovalItem}|array{ok: false, status: int, block?: \App\Data\StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, PurchaseOrder $po, ?string $ipAddress = null): array
    {
        if ($po->status !== 'DRAFT') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PO_NOT_SUBMITTABLE',
                'message' => 'Only DRAFT Purchase Orders can be submitted for approval.',
            ];
        }

        $po->load(['supplier', 'lines']);
        if ($po->lines->isEmpty()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PO_EMPTY_LINES',
                'message' => 'Purchase Order requires at least one line item.',
            ];
        }

        $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
            'subject_type' => 'PO',
            'subject_id' => $po->id,
            'subject_reference' => $po->po_number,
            'subject_summary' => sprintf(
                'PO %s to %s (%d items)',
                $po->po_number,
                $po->supplier?->name ?? 'Supplier',
                $po->lines->count(),
            ),
            'amount' => round((float) $po->total_amount, 2),
        ], $ipAddress);

        if (! $approval['ok']) {
            return $approval;
        }

        $po->forceFill([
            'status' => 'PENDING_APPROVAL',
            'submitted_at' => now(),
        ])->save();

        return [
            'ok' => true,
            'po' => $po->fresh(['branch', 'supplier', 'creator', 'lines.product']),
            'approval_item' => $approval['item'],
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     */
    private function replaceLines(string $tenantId, string $poId, array $lines): float
    {
        PurchaseOrderLine::query()
            ->where('tenant_id', $tenantId)
            ->where('purchase_order_id', $poId)
            ->delete();

        $total = 0.0;
        foreach ($lines as $line) {
            $product = Product::query()->where('tenant_id', $tenantId)->findOrFail($line['product_id']);
            $uomName = isset($line['uom_name']) && trim((string) $line['uom_name']) !== ''
                ? trim((string) $line['uom_name'])
                : $product->base_uom;

            $conversion = 1.0;
            if (strcasecmp($uomName, $product->base_uom) !== 0) {
                $uom = ProductUom::query()
                    ->where('tenant_id', $tenantId)
                    ->where('product_id', $product->id)
                    ->where('uom_name', $uomName)
                    ->first();
                $conversion = $uom instanceof ProductUom ? (float) $uom->conversion_to_base : (float) ($line['conversion_to_base'] ?? 1.0);
            }

            $qty = round((float) $line['ordered_qty'], 4);
            $unitPrice = round((float) $line['unit_price'], 4);
            $taxRate = isset($line['tax_rate']) ? (float) $line['tax_rate'] : (float) $product->tax_rate;
            $lineSubtotal = $qty * $unitPrice;
            $lineTotal = round($lineSubtotal * (1 + $taxRate), 4);
            $total += $lineTotal;

            PurchaseOrderLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'purchase_order_id' => $poId,
                'product_id' => $product->id,
                'uom_name' => $uomName,
                'conversion_to_base' => number_format($conversion, 4, '.', ''),
                'ordered_qty' => number_format($qty, 4, '.', ''),
                'received_qty' => '0.0000',
                'unit_price' => number_format($unitPrice, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($lineTotal, 4, '.', ''),
                'notes' => $line['notes'] ?? null,
                'is_sample_data' => false,
            ]);
        }

        return round($total, 4);
    }
}
