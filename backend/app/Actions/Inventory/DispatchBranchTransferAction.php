<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\BranchTransfer;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use App\Services\Warehouse\BatchAllocationService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Dispatches a Branch Transfer from origin branch at 0% markup (PRD 05 §6.6 & PRD 19 §6).
 * Posts TRANSFER_OUT movement, increments destination in_transit_qty, and posts Due From clearing GL.
 */
final class DispatchBranchTransferAction
{
    public function __construct(
        private readonly InventoryValuationStrategy $valuation,
        private readonly BatchAllocationService $batchAllocation,
        private readonly LedgerPostingService $ledger,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @return array{ok: true, transfer: BranchTransfer}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(Tenant $tenant, User $actor, BranchTransfer $transfer, ?string $ipAddress = null): array
    {
        try {
            $result = DB::transaction(function () use ($tenant, $actor, $transfer, $ipAddress): array {
                $locked = BranchTransfer::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($transfer->id);

                if (! $locked instanceof BranchTransfer || $locked->status !== 'DRAFT') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'TRANSFER_NOT_DISPATCHABLE',
                        'message' => 'Only DRAFT (or approved-to-dispatch) transfers can be dispatched.',
                    ];
                }

                if (! $actor->isTenantAdmin() && $actor->branch_id !== $locked->origin_branch_id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'error' => 'ORIGIN_BRANCH_ONLY',
                        'message' => 'Only staff assigned to the origin branch may dispatch this transfer.',
                    ];
                }

                $locked->load(['lines.product', 'originBranch']);
                $totalTransferValue = 0.0;

                foreach ($locked->lines as $line) {
                    $qty = (float) $line->requested_qty;
                    $product = $line->product;
                    $usesBatch = ($product instanceof Product && ($product->track_batches || $product->track_batch_expiry))
                        || $line->batch_id !== null;

                    $lineBatchId = $line->batch_id;
                    $lineBinId = $line->bin_id;
                    $lineBatchNumber = $line->batch_number;
                    $lineExpiryDate = $line->expiry_date;

                    if ($usesBatch) {
                        $allocs = $this->batchAllocation->allocateForTransaction(
                            tenantId: $tenant->id,
                            branchId: $locked->origin_branch_id,
                            productId: $line->product_id,
                            qty: $qty,
                            referenceType: 'BRANCH_TRANSFER',
                            referenceId: $locked->id,
                            actorId: $actor->id,
                            strategy: 'FEFO',
                            preferredBatchId: $line->batch_id,
                            preferredBinId: $line->bin_id,
                            excludeExpired: true,
                            allowShortfall: false,
                            notes: "Transfer dispatch {$locked->transfer_number}",
                        );
                        $lineBatchId = $allocs[0]['batch_id'] ?? $lineBatchId;
                        $lineBinId = $allocs[0]['bin_id'] ?? $lineBinId;
                        $lineBatchNumber = $allocs[0]['batch_number'] ?? $lineBatchNumber;
                        $lineExpiryDate = $allocs[0]['expiry_date'] ?? $lineExpiryDate;

                        $lineTotalCost = 0.0;
                        foreach ($allocs as $alloc) {
                            $out = $this->valuation->recordOutbound(
                                tenantId: $tenant->id,
                                branchId: $locked->origin_branch_id,
                                productId: $line->product_id,
                                outQty: $alloc['qty'],
                                movementType: 'TRANSFER_OUT',
                                referenceType: 'BRANCH_TRANSFER',
                                referenceId: $locked->id,
                                allowNegative: false,
                                batchId: $alloc['batch_id'],
                                binId: $alloc['bin_id'],
                            );
                            $lineTotalCost += $out['total_cost'];
                        }
                        $unitCostSnapshot = $qty > 0.0 ? round($lineTotalCost / $qty, 4) : 0.0;
                        $totalTransferValue += $lineTotalCost;
                    } else {
                        if ($lineBinId !== null) {
                            $this->batchAllocation->assertValidBranchBin($tenant->id, $locked->origin_branch_id, $lineBinId);
                        }
                        $out = $this->valuation->recordOutbound(
                            tenantId: $tenant->id,
                            branchId: $locked->origin_branch_id,
                            productId: $line->product_id,
                            outQty: $qty,
                            movementType: 'TRANSFER_OUT',
                            referenceType: 'BRANCH_TRANSFER',
                            referenceId: $locked->id,
                            allowNegative: false,
                            batchId: null,
                            binId: $lineBinId,
                        );
                        $unitCostSnapshot = $out['unit_cost'];
                        $totalTransferValue += $out['total_cost'];
                    }

                    $line->forceFill([
                        'batch_id' => $lineBatchId,
                        'bin_id' => $lineBinId,
                        'batch_number' => $lineBatchNumber,
                        'expiry_date' => $lineExpiryDate,
                        'dispatched_qty' => number_format($qty, 4, '.', ''),
                        'unit_cost_snapshot' => number_format($unitCostSnapshot, 4, '.', ''),
                    ])->save();

                    $destStock = $this->valuation->lockOrCreateStock($tenant->id, $locked->destination_branch_id, $line->product_id);
                    $destStock->forceFill([
                        'in_transit_qty' => number_format((float) $destStock->in_transit_qty + $qty, 4, '.', ''),
                    ])->save();
                }

                $locked->forceFill([
                    'status' => 'IN_TRANSIT',
                    'dispatched_by' => $actor->id,
                    'dispatched_at' => now(),
                ])->save();

                if ($totalTransferValue >= 0.0001) {
                    $amount = round($totalTransferValue, 4);
                    $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $locked->origin_branch_id,
                        actorId: $actor->id,
                        sourceType: 'BRANCH_TRANSFER_DISPATCH',
                        sourceId: $locked->id,
                        description: "Inter-branch transfer dispatch {$locked->transfer_number} (0% markup)",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::INTERBRANCH_DUE_FROM, 'debit' => $amount, 'memo' => "Due From destination {$locked->transfer_number}"],
                            ['coa_code' => SystemCoaCatalog::INVENTORY, 'credit' => $amount, 'memo' => "Inventory out {$locked->transfer_number}"],
                        ],
                    );
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $locked->origin_branch_id,
                    actorId: $actor->id,
                    eventType: 'BRANCH_TRANSFER_DISPATCHED',
                    targetType: 'branch_transfer',
                    targetId: $locked->id,
                    auditMetadata: [
                        'transfer_number' => $locked->transfer_number,
                        'total_transfer_value' => round($totalTransferValue, 4),
                    ],
                    ipAddress: $ipAddress,
                );

                $originName = $locked->originBranch?->name ?? 'cabang asal';
                $this->notifications->notifyBranchMembers($tenant->id, $locked->destination_branch_id, [
                    'category' => 'INVENTORY',
                    'severity' => 'INFO',
                    'title' => "Transfer Stok Masuk Dikirim: {$locked->transfer_number}",
                    'body' => "Pengiriman stok dari {$originName} sedang dalam perjalanan menuju cabang Anda.",
                    'action_url' => null,
                    'target_type' => 'branch_transfer',
                    'target_id' => $locked->id,
                    'metadata' => [
                        'transfer_number' => $locked->transfer_number,
                        'origin_branch_id' => $locked->origin_branch_id,
                    ],
                ], excludeUserId: $actor->id);

                return ['ok' => true, 'transfer' => $locked->fresh(['originBranch', 'destinationBranch', 'lines.product'])];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\DomainException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INSUFFICIENT_STOCK', 'message' => $e->getMessage()];
        }

        return $result;
    }
}
