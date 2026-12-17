<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\GoodsReceivedNote;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use App\Services\Warehouse\BatchAllocationService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Reverses a POSTED Goods Received Note (GRN):
 * - Blocks if already reversed or if active/verified Supplier Bills depend on its qty
 * - Blocks if stock has already been consumed/transferred (insufficient on-hand qty)
 * - Appends a GRN_REVERSAL outbound stock movement & reverses the original GRN GL journal
 * - Rolls back PO line received_qty & recalculates PO status (APPROVED / PARTIALLY_RECEIVED)
 */
final class ReverseGrnAction
{
    public function __construct(
        private readonly InventoryValuationStrategy $valuation,
        private readonly BatchAllocationService $batchAllocation,
        private readonly GrnLedgerAndPoStatusSynchronizer $grnLedgerAndStatus,
        private readonly ReverseGrnBillGuard $billGuard,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, grn: GoodsReceivedNote, reversal_journal_number: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        GoodsReceivedNote $grn,
        string $reason,
        ?string $ipAddress = null,
    ): array {
        if ($grn->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($branch->id, $grn->branch_id),
            ];
        }

        $cleanReason = trim($reason);

        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $grn, $cleanReason, $ipAddress): array {
                $lockedGrn = GoodsReceivedNote::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($grn->id);

                if (! $lockedGrn instanceof GoodsReceivedNote) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'GRN_NOT_FOUND',
                        'message' => 'Goods Received Note not found.',
                    ];
                }

                if ($lockedGrn->branch_id !== $branch->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => $this->sodEngine->branchContextMismatch($branch->id, $lockedGrn->branch_id),
                    ];
                }

                if ($lockedGrn->status !== 'POSTED') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'GRN_NOT_REVERSABLE',
                        'message' => "Only POSTED GRNs can be reversed (current status: {$lockedGrn->status}).",
                    ];
                }

                $lockedPo = PurchaseOrder::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($lockedGrn->purchase_order_id);

                if (! $lockedPo instanceof PurchaseOrder) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'PO_NOT_FOUND',
                        'message' => 'Parent Purchase Order for this GRN could not be found.',
                    ];
                }

                if (DB::getDriverName() === 'pgsql') {
                    DB::statement(
                        "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
                        ["po_three_way_match:{$lockedPo->id}"],
                    );
                }

                $billGuard = $this->billGuard->check($tenant->id, $lockedPo, $lockedGrn);
                if ($billGuard !== null) {
                    return $billGuard;
                }

                /** @var array<string, PurchaseOrderLine> $poLinesById */
                $poLinesById = PurchaseOrderLine::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('purchase_order_id', $lockedPo->id)
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id')
                    ->all();

                $lockedGrn->load(['lines.product']);
                $inventoryValueRemovedTotal = 0.0;

                foreach ($lockedGrn->lines as $line) {
                    $goodQty = round((float) $line->received_qty, 4);
                    if ($goodQty <= 0.0) {
                        continue;
                    }

                    $poLine = $poLinesById[$line->purchase_order_line_id] ?? null;
                    $isCapex = $poLine instanceof PurchaseOrderLine && ((bool) $poLine->is_asset_capex || $poLine->line_category === 'ASSET_CAPEX');
                    if ($poLine instanceof PurchaseOrderLine) {
                        $nextReceived = max(0.0, round((float) $poLine->received_qty - $goodQty, 4));
                        $poLine->forceFill([
                            'received_qty' => number_format($nextReceived, 4, '.', ''),
                        ])->save();
                    }

                    if ($isCapex) {
                        continue;
                    }

                    $conversion = max(0.0001, (float) $line->conversion_to_base);
                    $baseGoodQty = round($goodQty * $conversion, 4);

                    if ($line->batch_id !== null) {
                        $this->batchAllocation->reverseBatchInbound(
                            tenantId: $tenant->id,
                            branchId: $branch->id,
                            productId: $line->product_id,
                            batchId: $line->batch_id,
                            qty: $baseGoodQty,
                            referenceType: 'GOODS_RECEIVED_NOTE',
                            referenceId: $lockedGrn->id,
                            actorId: $actor->id,
                            notes: "GRN Reversal: {$cleanReason}",
                        );
                    }

                    $rev = $this->valuation->recordInboundReversal(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        productId: $line->product_id,
                        outQty: $baseGoodQty,
                        originalUnitCost: max(0.0, (float) $line->unit_cost),
                        movementType: 'GRN_REVERSAL',
                        referenceType: 'GOODS_RECEIVED_NOTE',
                        referenceId: $lockedGrn->id,
                        batchId: $line->batch_id,
                        binId: $line->bin_id,
                        sourceLineId: $line->id,
                    );
                    $inventoryValueRemovedTotal += $rev['inventory_value_removed'];
                }

                $nextPoStatus = $this->grnLedgerAndStatus->syncPurchaseOrderStatus($lockedPo);

                $reversalJe = $this->grnLedgerAndStatus->postReversalJournal(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    grn: $lockedGrn,
                    reason: $cleanReason,
                    inventoryValueRemovedTotal: round($inventoryValueRemovedTotal, 4),
                );
                $reversalJournalNumber = $reversalJe?->journal_number;

                $lockedGrn->forceFill([
                    'status' => 'REVERSED',
                    'reversed_by' => $actor->id,
                    'reversed_at' => now(),
                    'reversal_reason' => $cleanReason,
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'GRN_REVERSED',
                    targetType: 'goods_received_note',
                    targetId: $lockedGrn->id,
                    auditMetadata: [
                        'grn_number' => $lockedGrn->grn_number,
                        'po_number' => $lockedPo->po_number,
                        'po_status_after' => $nextPoStatus,
                        'reversal_journal_number' => $reversalJournalNumber,
                        'reason' => $cleanReason,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'grn' => $lockedGrn->fresh(['branch', 'purchaseOrder.supplier', 'receiver', 'reverser', 'lines.product']),
                    'reversal_journal_number' => $reversalJournalNumber,
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\DomainException $e) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'GRN_INSUFFICIENT_STOCK',
                'message' => $e->getMessage(),
            ];
        }
    }
}
