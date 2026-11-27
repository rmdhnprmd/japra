<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Exceptions\DomainBlockException;
use App\Models\BranchTransfer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Dispatches a Branch Transfer from origin branch at 0% markup (PRD 05 §6.6 & PRD 19 §6).
 * Posts TRANSFER_OUT movement, increments destination in_transit_qty, and posts Due From clearing GL.
 */
final class DispatchBranchTransferAction
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @return array{ok: true, transfer: BranchTransfer}|array{ok: false, status: int, block?: \App\Data\StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(Tenant $tenant, User $actor, BranchTransfer $transfer, ?string $ipAddress = null): array
    {
        if ($transfer->status !== 'DRAFT') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'TRANSFER_NOT_DISPATCHABLE',
                'message' => 'Only DRAFT (or approved-to-dispatch) transfers can be dispatched.',
            ];
        }

        if (! $actor->isTenantAdmin() && $actor->branch_id !== $transfer->origin_branch_id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ORIGIN_BRANCH_ONLY',
                'message' => 'Only staff assigned to the origin branch may dispatch this transfer.',
            ];
        }

        try {
            DB::transaction(function () use ($tenant, $actor, $transfer, $ipAddress): void {
                $transfer->load('lines');
                $totalTransferValue = 0.0;

                foreach ($transfer->lines as $line) {
                    $qty = (float) $line->requested_qty;
                    $out = $this->valuation->recordOutbound(
                        tenantId: $tenant->id,
                        branchId: $transfer->origin_branch_id,
                        productId: $line->product_id,
                        outQty: $qty,
                        movementType: 'TRANSFER_OUT',
                        referenceType: 'BRANCH_TRANSFER',
                        referenceId: $transfer->id,
                        allowNegative: false,
                    );

                    $line->forceFill([
                        'dispatched_qty' => number_format($qty, 4, '.', ''),
                        'unit_cost_snapshot' => number_format($out['unit_cost'], 4, '.', ''),
                    ])->save();

                    $destStock = $this->valuation->lockOrCreateStock($tenant->id, $transfer->destination_branch_id, $line->product_id);
                    $destStock->forceFill([
                        'in_transit_qty' => number_format((float) $destStock->in_transit_qty + $qty, 4, '.', ''),
                    ])->save();

                    $totalTransferValue += $out['total_cost'];
                }

                $transfer->forceFill([
                    'status' => 'IN_TRANSIT',
                    'dispatched_by' => $actor->id,
                    'dispatched_at' => now(),
                ])->save();

                if ($totalTransferValue >= 0.0001) {
                    $amount = round($totalTransferValue, 4);
                    $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $transfer->origin_branch_id,
                        actorId: $actor->id,
                        sourceType: 'BRANCH_TRANSFER_DISPATCH',
                        sourceId: $transfer->id,
                        description: "Inter-branch transfer dispatch {$transfer->transfer_number} (0% markup)",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::INTERBRANCH_DUE_FROM, 'debit' => $amount, 'memo' => "Due From destination {$transfer->transfer_number}"],
                            ['coa_code' => SystemCoaCatalog::INVENTORY, 'credit' => $amount, 'memo' => "Inventory out {$transfer->transfer_number}"],
                        ],
                    );
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $transfer->origin_branch_id,
                    actorId: $actor->id,
                    eventType: 'BRANCH_TRANSFER_DISPATCHED',
                    targetType: 'branch_transfer',
                    targetId: $transfer->id,
                    auditMetadata: [
                        'transfer_number' => $transfer->transfer_number,
                        'total_transfer_value' => round($totalTransferValue, 4),
                    ],
                    ipAddress: $ipAddress,
                );

                $originName = $transfer->originBranch?->name ?? 'cabang asal';
                $this->notifications->notifyBranchMembers($tenant->id, $transfer->destination_branch_id, [
                    'category' => 'INVENTORY',
                    'severity' => 'INFO',
                    'title' => "Transfer Stok Masuk Dikirim: {$transfer->transfer_number}",
                    'body' => "Pengiriman stok dari {$originName} sedang dalam perjalanan menuju cabang Anda.",
                    'action_url' => null,
                    'target_type' => 'branch_transfer',
                    'target_id' => $transfer->id,
                    'metadata' => [
                        'transfer_number' => $transfer->transfer_number,
                        'origin_branch_id' => $transfer->origin_branch_id,
                    ],
                ], excludeUserId: $actor->id);
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\DomainException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INSUFFICIENT_STOCK', 'message' => $e->getMessage()];
        }

        return ['ok' => true, 'transfer' => $transfer->fresh(['originBranch', 'destinationBranch', 'lines.product'])];
    }
}
