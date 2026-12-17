<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\GoodsReceivedNote;
use App\Models\GoodsReceivedNoteLine;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use App\Services\Warehouse\BatchAllocationService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Records Physical Goods Received Notes (GRN) against APPROVED / PARTIALLY_RECEIVED POs (PRD 19 §3, PRD 21 §3):
 * - Enforces PO status guard (422 if not APPROVED/PARTIALLY_RECEIVED)
 * - Enforces Anti-Self-GRN SoD guard (403 SOD_SELF_APPROVAL if receiver == PO creator)
 * - Enforces Over-Received Guard (422 if accepted good qty > open PO qty; damaged_qty is RTV & stays open)
 * - Triggers PSAK 202 Moving Average valuation + balanced GL (Inventory + COGS Variance vs GRN Clearing)
 */
final class RecordGrnAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly InventoryValuationStrategy $valuation,
        private readonly BatchAllocationService $batchAllocation,
        private readonly GrnLedgerAndPoStatusSynchronizer $grnLedgerAndStatus,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, grn: GoodsReceivedNote, cogs_variance_total: float}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $hasPositiveQty = false;
        foreach ($data['lines'] as $row) {
            if (round((float) $row['received_qty'], 4) > 0.0 || round((float) ($row['damaged_qty'] ?? 0), 4) > 0.0) {
                $hasPositiveQty = true;
                break;
            }
        }

        if (! $hasPositiveQty) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'GRN_EMPTY_QUANTITIES',
                'message' => 'At least one GRN line must have a positive received or damaged quantity.',
            ];
        }

        $cogsVarianceTotal = 0.0;

        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $data, $ipAddress, &$cogsVarianceTotal): array {
                $po = PurchaseOrder::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($data['purchase_order_id']);

                if (! $po instanceof PurchaseOrder) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'PO_NOT_FOUND',
                        'message' => 'Purchase Order was not found.',
                    ];
                }

                if ($po->branch_id !== $branch->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => $this->sodEngine->branchContextMismatch($branch->id, $po->branch_id),
                    ];
                }

                if (! in_array($po->status, ['APPROVED', 'PARTIALLY_RECEIVED'], true)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'PO_NOT_RECEIVABLE',
                        'message' => "Purchase Order {$po->po_number} must be APPROVED or PARTIALLY_RECEIVED before recording GRN (current: {$po->status}).",
                    ];
                }

                if ($po->created_by === $actor->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => $this->sodEngine->selfApprovalGuard($po->created_by, $actor->id),
                    ];
                }

                /** @var array<string, PurchaseOrderLine> $poLinesById */
                $poLinesById = PurchaseOrderLine::query()
                    ->with('product:id,sku,name,track_batches,track_batch_expiry,use_bins,is_stock_tracked')
                    ->where('purchase_order_id', $po->id)
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id')
                    ->all();

                $requestedGoodByLineId = [];
                foreach ($data['lines'] as $row) {
                    $poLine = $poLinesById[$row['purchase_order_line_id']] ?? null;
                    if (! $poLine instanceof PurchaseOrderLine) {
                        return [
                            'ok' => false,
                            'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                            'error' => 'INVALID_PO_LINE',
                            'message' => 'One or more GRN lines do not belong to the specified Purchase Order.',
                        ];
                    }

                    $goodQty = round((float) $row['received_qty'], 4);
                    $requestedGoodByLineId[$poLine->id] = round(($requestedGoodByLineId[$poLine->id] ?? 0.0) + $goodQty, 4);
                    $remaining = round((float) $poLine->ordered_qty - (float) $poLine->received_qty, 4);

                    // Only accepted good quantity updates PO received_qty & stock; damaged_qty is RTV and remains open for replacement.
                    if ($requestedGoodByLineId[$poLine->id] > ($remaining + 0.0001)) {
                        return [
                            'ok' => false,
                            'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                            'error' => 'GRN_OVER_RECEIVED_BLOCKED',
                            'message' => sprintf(
                                'Over-received quantity blocked: accepted good quantity (%.4f) exceeds remaining open PO quantity (%.4f).',
                                $requestedGoodByLineId[$poLine->id],
                                $remaining,
                            ),
                        ];
                    }

                    if ($goodQty > 0.0 && ! (bool) $poLine->is_asset_capex) {
                        /** @var ?Product $prod */
                        $prod = $poLine->product;
                        $requiresBatch = $prod instanceof Product && ($prod->track_batches || $prod->track_batch_expiry);
                        $requiresBin = (bool) $branch->use_bins || ($prod instanceof Product && $prod->use_bins);
                        $batchNo = isset($row['batch_number']) ? trim((string) $row['batch_number']) : '';
                        $expiryDate = isset($row['expiry_date']) ? trim((string) $row['expiry_date']) : '';
                        $binId = isset($row['bin_id']) ? trim((string) $row['bin_id']) : '';

                        if ($requiresBatch && ($batchNo === '' || $expiryDate === '')) {
                            return [
                                'ok' => false,
                                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                                'error' => 'BATCH_INFO_REQUIRED',
                                'message' => sprintf('Product %s requires batch_number and expiry_date when receiving GRN.', $prod?->sku ?? $poLine->product_id),
                            ];
                        }

                        if ($requiresBin && $binId === '') {
                            return [
                                'ok' => false,
                                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                                'error' => 'BIN_REQUIRED',
                                'message' => sprintf('Product %s / Branch %s requires target bin_id when receiving GRN.', $prod?->sku ?? $poLine->product_id, $branch->code),
                            ];
                        }

                        if ($binId !== '') {
                            try {
                                $this->batchAllocation->assertValidBranchBin($tenant->id, $branch->id, $binId);
                            } catch (\InvalidArgumentException $e) {
                                return [
                                    'ok' => false,
                                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                                    'error' => 'INVALID_WAREHOUSE_BIN',
                                    'message' => $e->getMessage(),
                                ];
                            }
                        }
                    }
                }

                $grn = GoodsReceivedNote::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'purchase_order_id' => $po->id,
                    'grn_number' => $this->numberGenerator->next($tenant->id, 'goods_received_notes', 'grn_number', 'GRN'),
                    'vendor_delivery_no' => isset($data['vendor_delivery_no']) ? trim((string) $data['vendor_delivery_no']) ?: null : null,
                    'status' => 'POSTED',
                    'notes' => $data['notes'] ?? null,
                    'received_by' => $actor->id,
                    'received_at' => now(),
                    'is_sample_data' => false,
                ]);

                $inventoryAddedTotal = 0.0;
                $clearingCreditTotal = 0.0;
                $purchasePriceVarianceTotal = 0.0;
                /** @var array<string, float> $capexDebitsByCoa */
                $capexDebitsByCoa = [];

                foreach ($data['lines'] as $row) {
                    $poLine = $poLinesById[$row['purchase_order_line_id']];
                    $isCapex = (bool) $poLine->is_asset_capex || $poLine->line_category === 'ASSET_CAPEX';
                    $goodQty = round((float) $row['received_qty'], 4);
                    $damagedQty = round((float) ($row['damaged_qty'] ?? 0), 4);
                    $conversion = (float) $poLine->conversion_to_base;
                    $unitPricePerOrderUom = (float) $poLine->unit_price;
                    $unitCostPerBase = $conversion > 0.0 ? round($unitPricePerOrderUom / $conversion, 4) : $unitPricePerOrderUom;
                    $baseGoodQty = round($goodQty * $conversion, 4);
                    $lineTotal = round($goodQty * $unitPricePerOrderUom, 4);

                    $rawBatchNo = ! $isCapex && isset($row['batch_number']) ? trim((string) $row['batch_number']) : '';
                    $rawExpiry = ! $isCapex && isset($row['expiry_date']) && trim((string) $row['expiry_date']) !== '' ? trim((string) $row['expiry_date']) : null;
                    $rawBinId = ! $isCapex && isset($row['bin_id']) && trim((string) $row['bin_id']) !== '' ? trim((string) $row['bin_id']) : null;
                    $batchId = null;

                    if (! $isCapex && $goodQty > 0.0 && $rawBatchNo !== '') {
                        $batchRes = $this->batchAllocation->receiveIntoBatch(
                            tenantId: $tenant->id,
                            branchId: $branch->id,
                            productId: $poLine->product_id,
                            qty: $baseGoodQty,
                            unitCost: $unitCostPerBase,
                            batchNumber: $rawBatchNo,
                            expiryDate: $rawExpiry,
                            binId: $rawBinId,
                            sourceType: 'GRN',
                            sourceId: $grn->id,
                            actorId: $actor->id,
                            notes: $row['notes'] ?? null,
                        );
                        $batchId = $batchRes['batch_id'];
                        $rawBinId = $batchRes['bin_id'];
                    }

                    $grnLine = GoodsReceivedNoteLine::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'goods_received_note_id' => $grn->id,
                        'purchase_order_line_id' => $poLine->id,
                        'product_id' => $poLine->product_id,
                        'batch_id' => $batchId,
                        'bin_id' => $rawBinId,
                        'batch_number' => $rawBatchNo !== '' ? strtoupper($rawBatchNo) : null,
                        'expiry_date' => $rawExpiry,
                        'uom_name' => $poLine->uom_name,
                        'conversion_to_base' => number_format($conversion, 4, '.', ''),
                        'received_qty' => number_format($goodQty, 4, '.', ''),
                        'damaged_qty' => number_format($damagedQty, 4, '.', ''),
                        'unit_cost' => number_format($unitCostPerBase, 4, '.', ''),
                        'line_total' => number_format($lineTotal, 4, '.', ''),
                        'notes' => $row['notes'] ?? null,
                        'is_sample_data' => false,
                    ]);

                    // Only accepted good quantity updates PO received_qty; damaged items are RTV / excluded from stock
                    if ($goodQty > 0.0) {
                        $poLine->forceFill([
                            'received_qty' => number_format((float) $poLine->received_qty + $goodQty, 4, '.', ''),
                        ])->save();

                        if ($isCapex) {
                            $poRate = strtoupper((string) ($po->currency_code ?: 'IDR')) === 'IDR'
                                ? 1.0
                                : max(0.000001, (float) ($po->exchange_rate ?: 1.0));
                            $capexCoa = strtoupper(trim((string) ($poLine->capex_asset_coa_code ?: SystemCoaCatalog::FIXED_ASSET)));
                            $capexBaseValue = round($lineTotal * $poRate, 4);
                            if ($capexBaseValue >= 0.0001) {
                                $capexDebitsByCoa[$capexCoa] = round(($capexDebitsByCoa[$capexCoa] ?? 0.0) + $capexBaseValue, 4);
                                $clearingCreditTotal += $capexBaseValue;
                            }
                        } else {
                            $val = $this->valuation->recordInbound(
                                tenantId: $tenant->id,
                                branchId: $branch->id,
                                productId: $poLine->product_id,
                                inQty: $baseGoodQty,
                                inUnitCost: $unitCostPerBase,
                                movementType: 'GRN',
                                referenceType: 'GOODS_RECEIVED_NOTE',
                                referenceId: $grn->id,
                                batchId: $batchId,
                                binId: $rawBinId,
                                sourceLineId: $grnLine->id,
                            );

                            $inventoryAddedTotal += $val['inventory_value_added'];
                            $cogsVarianceTotal += $val['cogs_variance'];
                            $purchasePriceVarianceTotal += $val['purchase_price_variance'];
                            $clearingCreditTotal += ($val['inventory_value_added'] + $val['cogs_variance'] + $val['purchase_price_variance']);
                        }
                    }
                }

                $this->grnLedgerAndStatus->syncPurchaseOrderStatus($po);

                $this->grnLedgerAndStatus->postReceiptJournal(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    grn: $grn,
                    inventoryValue: round($inventoryAddedTotal, 4),
                    cogsVariance: round($cogsVarianceTotal, 4),
                    clearingCredit: round($clearingCreditTotal, 4),
                    purchasePriceVariance: round($purchasePriceVarianceTotal, 4),
                    capexDebitsByCoa: $capexDebitsByCoa,
                );

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'GRN_POSTED',
                    targetType: 'goods_received_note',
                    targetId: $grn->id,
                    auditMetadata: [
                        'grn_number' => $grn->grn_number,
                        'po_number' => $po->po_number,
                        'po_status_after' => $po->status,
                        'cogs_variance' => round($cogsVarianceTotal, 4),
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'grn' => $grn->load(['branch', 'purchaseOrder.supplier', 'receiver', 'lines.product']),
                    'cogs_variance_total' => round($cogsVarianceTotal, 4),
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }
}
