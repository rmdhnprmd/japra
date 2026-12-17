<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\BranchTransfer;
use App\Models\BranchTransferLine;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use App\Services\Warehouse\BatchAllocationService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Receives an IN_TRANSIT Branch Transfer at the destination branch (PRD 05 §6.6 & PRD 19 §6):
 * - Enforces Anti-Self-Receive (SOD_SELF_APPROVAL) when receiver == dispatcher
 * - Handles exact receive, Shortage (3 options: ESCALATE_SHORTAGE, LOGISTICS_CLAIM, SHRINKAGE_WRITE_OFF),
 *   and Over-Received (2 options: RETURN_EXCESS, ACCEPT_EXCESS)
 * - Posts Due To clearing GL at 0% markup matching origin's unit_cost_snapshot
 */
final class ReceiveBranchTransferAction
{
    public function __construct(
        private readonly InventoryValuationStrategy $valuation,
        private readonly BatchAllocationService $batchAllocation,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, transfer: BranchTransfer}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(Tenant $tenant, User $actor, BranchTransfer $transfer, array $data, ?string $ipAddress = null): array
    {
        $receivedByLine = [];
        $lineMetaByLine = [];
        foreach ($data['lines'] as $row) {
            $receivedByLine[$row['line_id']] = round((float) $row['received_qty'], 4);
            $lineMetaByLine[$row['line_id']] = [
                'bin_id' => isset($row['bin_id']) && $row['bin_id'] !== '' ? (string) $row['bin_id'] : null,
                'batch_number' => isset($row['batch_number']) && trim((string) $row['batch_number']) !== '' ? strtoupper(trim((string) $row['batch_number'])) : null,
                'expiry_date' => isset($row['expiry_date']) && trim((string) $row['expiry_date']) !== '' ? trim((string) $row['expiry_date']) : null,
            ];
        }

        $shortageResolution = isset($data['shortage_resolution']) ? strtoupper((string) $data['shortage_resolution']) : null;
        $overResolution = isset($data['over_receive_resolution']) ? strtoupper((string) $data['over_receive_resolution']) : null;

        try {
            $result = DB::transaction(function () use ($tenant, $actor, $transfer, $receivedByLine, $lineMetaByLine, $shortageResolution, $overResolution, $data, $ipAddress): array {
                $locked = BranchTransfer::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($transfer->id);

                if (! $locked instanceof BranchTransfer || $locked->status !== 'IN_TRANSIT') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'TRANSFER_NOT_IN_TRANSIT',
                        'message' => 'Only IN_TRANSIT branch transfers can be received.',
                    ];
                }

                if (! $actor->isTenantAdmin() && $actor->branch_id !== $locked->destination_branch_id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'error' => 'DESTINATION_BRANCH_ONLY',
                        'message' => 'Only staff assigned to the destination branch may receive this transfer.',
                    ];
                }

                if ($locked->dispatched_by !== null && $locked->dispatched_by === $actor->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => $this->sodEngine->selfApprovalGuard($locked->dispatched_by, $actor->id),
                    ];
                }

                $transfer = $locked;
                $transfer->load(['lines.product', 'destinationBranch']);

                $hasShortage = false;
                $hasOver = false;
                $dispatchedValue = 0.0;
                $receivedInventoryValue = 0.0;
                $shortageValue = 0.0;
                $cogsVarianceTotal = 0.0;

                foreach ($transfer->lines as $line) {
                    /** @var BranchTransferLine $line */
                    $dispatched = (float) $line->dispatched_qty;
                    $unitCost = (float) $line->unit_cost_snapshot;
                    $received = $receivedByLine[$line->id] ?? $dispatched;

                    if ($received < $dispatched) {
                        $hasShortage = true;
                        $shortageValue += ($dispatched - $received) * $unitCost;
                    } elseif ($received > $dispatched) {
                        $hasOver = true;
                    }

                    $effectiveInbound = ($received > $dispatched && $overResolution === 'RETURN_EXCESS')
                        ? $dispatched
                        : $received;

                    $meta = $lineMetaByLine[$line->id] ?? ['bin_id' => null, 'batch_number' => null, 'expiry_date' => null];
                    $destBinId = $meta['bin_id'] ?? $line->destination_bin_id;
                    $product = $line->product;
                    $requiresBin = (bool) ($transfer->destinationBranch?->use_bins ?? false)
                        || ($product instanceof Product && $product->use_bins);

                    if ($effectiveInbound > 0.0 && $requiresBin && ($destBinId === null || $destBinId === '')) {
                        throw new \InvalidArgumentException(sprintf('Destination bin_id is required when receiving %s.', $product?->sku ?? $line->product_id));
                    }
                    if ($destBinId !== null && $destBinId !== '') {
                        $this->batchAllocation->assertValidBranchBin($tenant->id, $transfer->destination_branch_id, $destBinId);
                    }

                    $destBatchId = null;
                    $effectiveBatchNo = $meta['batch_number'] ?? $line->batch_number;
                    $effectiveExpiry = $meta['expiry_date'] ?? ($line->expiry_date ? (string) $line->expiry_date : null);
                    $usesBatch = $effectiveBatchNo !== null
                        || ($product instanceof Product && ($product->track_batches || $product->track_batch_expiry));

                    if ($effectiveInbound > 0.0 && $usesBatch && $effectiveBatchNo !== null) {
                        $batchRes = $this->batchAllocation->receiveIntoBatch(
                            tenantId: $tenant->id,
                            branchId: $transfer->destination_branch_id,
                            productId: $line->product_id,
                            qty: $effectiveInbound,
                            unitCost: $unitCost,
                            batchNumber: $effectiveBatchNo,
                            expiryDate: $effectiveExpiry,
                            binId: $destBinId,
                            sourceType: 'TRANSFER_IN',
                            sourceId: $transfer->id,
                            actorId: $actor->id,
                            notes: "Transfer receive {$transfer->transfer_number}",
                        );
                        $destBatchId = $batchRes['batch_id'];
                        $destBinId = $batchRes['bin_id'];
                    }

                    $line->forceFill([
                        'received_qty' => number_format($received, 4, '.', ''),
                        'destination_bin_id' => $destBinId,
                        'batch_number' => $effectiveBatchNo,
                        'expiry_date' => $effectiveExpiry,
                    ])->save();

                    $destStock = $this->valuation->lockOrCreateStock($tenant->id, $transfer->destination_branch_id, $line->product_id);
                    $destStock->forceFill([
                        'in_transit_qty' => number_format(max(0.0, (float) $destStock->in_transit_qty - $dispatched), 4, '.', ''),
                    ])->save();

                    if ($effectiveInbound > 0.0) {
                        $inRes = $this->valuation->recordInbound(
                            tenantId: $tenant->id,
                            branchId: $transfer->destination_branch_id,
                            productId: $line->product_id,
                            inQty: $effectiveInbound,
                            inUnitCost: $unitCost,
                            movementType: 'TRANSFER_IN',
                            referenceType: 'BRANCH_TRANSFER',
                            referenceId: $transfer->id,
                            batchId: $destBatchId,
                            binId: $destBinId,
                            sourceLineId: $line->id,
                        );
                        $receivedInventoryValue += $inRes['inventory_value_added'];
                        $cogsVarianceTotal += $inRes['cogs_variance'];
                    }

                    $dispatchedValue += $dispatched * $unitCost;
                }

                $finalStatus = 'RECEIVED';
                if ($hasShortage) {
                    $finalStatus = ($shortageResolution === 'LOGISTICS_CLAIM' || $shortageResolution === 'SHRINKAGE_WRITE_OFF')
                        ? 'RESOLVED'
                        : 'SHORTAGE_ESCALATED';
                } elseif ($hasOver) {
                    $finalStatus = ($overResolution === 'RETURN_EXCESS' || $overResolution === 'ACCEPT_EXCESS')
                        ? 'RESOLVED'
                        : 'OVER_RECEIVED';
                }

                $transfer->forceFill([
                    'status' => $finalStatus,
                    'received_by' => $actor->id,
                    'received_at' => now(),
                    'shortage_resolution' => $hasShortage ? ($shortageResolution ?? 'ESCALATE_SHORTAGE') : null,
                    'over_receive_resolution' => $hasOver ? ($overResolution ?? 'RETURN_EXCESS') : null,
                    'resolution_notes' => $data['resolution_notes'] ?? null,
                    'resolved_by' => $finalStatus === 'RESOLVED' ? $actor->id : null,
                    'resolved_at' => $finalStatus === 'RESOLVED' ? now() : null,
                ])->save();

                $this->postDestinationJournal(
                    tenantId: $tenant->id,
                    transfer: $transfer,
                    actorId: $actor->id,
                    dispatchedValue: round($dispatchedValue, 4),
                    receivedInventoryValue: round($receivedInventoryValue, 4),
                    shortageValue: round($shortageValue, 4),
                    cogsVariance: round($cogsVarianceTotal, 4),
                    shortageResolution: $shortageResolution,
                );

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $transfer->destination_branch_id,
                    actorId: $actor->id,
                    eventType: 'BRANCH_TRANSFER_RECEIVED',
                    targetType: 'branch_transfer',
                    targetId: $transfer->id,
                    auditMetadata: [
                        'transfer_number' => $transfer->transfer_number,
                        'status' => $finalStatus,
                        'has_shortage' => $hasShortage,
                        'has_over_receive' => $hasOver,
                    ],
                    ipAddress: $ipAddress,
                );

                $this->notifications->notifyBranchMembers($tenant->id, $transfer->destination_branch_id, [
                    'category' => 'INVENTORY',
                    'severity' => $hasShortage ? 'WARNING' : 'SUCCESS',
                    'title' => $hasShortage
                        ? "Transfer Diterima Dengan Selisih Kurang: {$transfer->transfer_number}"
                        : "Transfer Stok Diterima: {$transfer->transfer_number}",
                    'body' => $hasShortage
                        ? "{$actor->full_name} mencatat penerimaan {$transfer->transfer_number} dengan selisih kurang ({$finalStatus})."
                        : "{$actor->full_name} menyelesaikan penerimaan stok {$transfer->transfer_number} di cabang.",
                    'action_url' => null,
                    'target_type' => 'branch_transfer',
                    'target_id' => $transfer->id,
                    'metadata' => [
                        'transfer_number' => $transfer->transfer_number,
                        'status' => $finalStatus,
                    ],
                ], excludeUserId: $actor->id);

                if ($finalStatus === 'SHORTAGE_ESCALATED') {
                    $this->notifications->notifyRoles($tenant->id, ['BRANCH_MANAGER'], [
                        'category' => 'INVENTORY',
                        'severity' => 'WARNING',
                        'title' => "Eskalasi Selisih Transfer: {$transfer->transfer_number}",
                        'body' => "Penerimaan {$transfer->transfer_number} mengalami selisih kurang dan membutuhkan tindak lanjut.",
                        'action_url' => '/inventory/transfers',
                        'target_type' => 'branch_transfer',
                        'target_id' => $transfer->id,
                        'metadata' => [
                            'transfer_number' => $transfer->transfer_number,
                            'status' => $finalStatus,
                        ],
                    ], branchId: $transfer->origin_branch_id, excludeUserId: $actor->id, includeTenantAdmins: true);
                }

                return ['ok' => true, 'transfer' => $transfer->fresh(['originBranch', 'destinationBranch', 'lines.product'])];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_WAREHOUSE_BIN', 'message' => $e->getMessage()];
        }

        return $result;
    }

    private function postDestinationJournal(
        string $tenantId,
        BranchTransfer $transfer,
        string $actorId,
        float $dispatchedValue,
        float $receivedInventoryValue,
        float $shortageValue,
        float $cogsVariance,
        ?string $shortageResolution,
    ): void {
        if ($dispatchedValue < 0.0001 && $receivedInventoryValue < 0.0001) {
            return;
        }

        $lines = [];
        if ($receivedInventoryValue >= 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => $receivedInventoryValue, 'memo' => "Transfer in {$transfer->transfer_number}"];
        }
        if ($cogsVariance > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS_VARIANCE, 'debit' => $cogsVariance, 'memo' => "Negative-stock COGS variance {$transfer->transfer_number}"];
        } elseif ($cogsVariance < -0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS_VARIANCE, 'credit' => abs($cogsVariance), 'memo' => "Negative-stock COGS variance {$transfer->transfer_number}"];
        }
        if ($shortageValue >= 0.0001) {
            $shortageCoa = $shortageResolution === 'SHRINKAGE_WRITE_OFF'
                ? SystemCoaCatalog::INVENTORY_SHRINKAGE
                : SystemCoaCatalog::LOGISTICS_CLAIM;
            $lines[] = ['coa_code' => $shortageCoa, 'debit' => $shortageValue, 'memo' => "Transfer shortage ({$shortageResolution}) {$transfer->transfer_number}"];
        }

        $totalDebits = array_sum(array_map(static fn (array $l): float => (float) ($l['debit'] ?? 0), $lines));
        $totalCredits = array_sum(array_map(static fn (array $l): float => (float) ($l['credit'] ?? 0), $lines));
        $dueToAmount = round($totalDebits - $totalCredits, 4);

        if ($dueToAmount >= 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INTERBRANCH_DUE_TO, 'credit' => $dueToAmount, 'memo' => "Due To origin {$transfer->transfer_number}"];
        }

        if (count($lines) >= 2) {
            $this->ledger->post(
                tenantId: $tenantId,
                branchId: $transfer->destination_branch_id,
                actorId: $actorId,
                sourceType: 'BRANCH_TRANSFER_RECEIVE',
                sourceId: $transfer->id,
                description: "Inter-branch transfer receipt {$transfer->transfer_number} (0% markup)",
                lines: $lines,
            );
        }
    }
}
