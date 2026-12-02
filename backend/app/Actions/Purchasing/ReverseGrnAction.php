<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\GoodsReceivedNote;
use App\Models\GoodsReceivedNoteLine;
use App\Models\JournalEntry;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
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
    private const ACTIVE_BILL_STATUSES = [
        'PENDING_VERIFICATION',
        'VERIFIED',
        'APPROVED',
        'PARTIALLY_PAID',
        'PAID',
    ];

    public function __construct(
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, grn: GoodsReceivedNote, reversal_journal_number: ?string}|array{ok: false, status: int, block?: \App\Data\StructuredBlockPayload, error?: string, message?: string}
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

                $billGuard = $this->guardAgainstActiveBills($tenant->id, $lockedPo, $lockedGrn);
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

                foreach ($lockedGrn->lines as $line) {
                    $goodQty = round((float) $line->received_qty, 4);
                    if ($goodQty <= 0.0) {
                        continue;
                    }

                    $poLine = $poLinesById[$line->purchase_order_line_id] ?? null;
                    if ($poLine instanceof PurchaseOrderLine) {
                        $nextReceived = max(0.0, round((float) $poLine->received_qty - $goodQty, 4));
                        $poLine->forceFill([
                            'received_qty' => number_format($nextReceived, 4, '.', ''),
                        ])->save();
                    }

                    $conversion = max(0.0001, (float) $line->conversion_to_base);
                    $baseGoodQty = round($goodQty * $conversion, 4);

                    $this->valuation->recordOutbound(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        productId: $line->product_id,
                        outQty: $baseGoodQty,
                        movementType: 'GRN_REVERSAL',
                        referenceType: 'GOODS_RECEIVED_NOTE',
                        referenceId: $lockedGrn->id,
                        allowNegative: false,
                    );
                }

                $lockedPo->load('lines');
                $allReceived = $lockedPo->lines->every(
                    static fn (PurchaseOrderLine $l): bool => ((float) $l->received_qty + 0.0001) >= (float) $l->ordered_qty,
                );
                $anyReceived = $lockedPo->lines->some(
                    static fn (PurchaseOrderLine $l): bool => (float) $l->received_qty > 0.0001,
                );

                $nextPoStatus = $allReceived
                    ? 'FULLY_RECEIVED'
                    : ($anyReceived ? 'PARTIALLY_RECEIVED' : 'APPROVED');

                $lockedPo->forceFill(['status' => $nextPoStatus])->save();

                $reversalJe = $this->postReversalJournal($tenant->id, $branch->id, $actor->id, $lockedGrn, $cleanReason);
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

    /**
     * @return array{ok: false, status: int, error: string, message: string}|null
     */
    private function guardAgainstActiveBills(string $tenantId, PurchaseOrder $po, GoodsReceivedNote $grn): ?array
    {
        $activeBills = SupplierBill::query()
            ->with('lines')
            ->where('tenant_id', $tenantId)
            ->where('purchase_order_id', $po->id)
            ->whereIn('status', self::ACTIVE_BILL_STATUSES)
            ->get();

        if ($activeBills->isEmpty()) {
            return null;
        }

        $billedQty = 0.0;
        $billedSubtotal = 0.0;
        foreach ($activeBills as $bill) {
            foreach ($bill->lines as $line) {
                $billedQty += (float) $line->qty;
                $billedSubtotal += round((float) $line->qty * (float) $line->unit_price, 4);
            }
        }
        $billedSubtotal = round($billedSubtotal, 4);

        $remainingLines = GoodsReceivedNoteLine::query()
            ->join('goods_received_notes as grn', 'grn.id', '=', 'goods_received_note_lines.goods_received_note_id')
            ->where('goods_received_note_lines.tenant_id', $tenantId)
            ->where('grn.purchase_order_id', $po->id)
            ->where('grn.status', 'POSTED')
            ->where('grn.id', '!=', $grn->id)
            ->select(['goods_received_note_lines.received_qty', 'goods_received_note_lines.line_total'])
            ->get();

        $remainingQty = 0.0;
        $remainingSubtotal = 0.0;
        foreach ($remainingLines as $line) {
            $remainingQty += (float) $line->received_qty;
            $remainingSubtotal += (float) $line->line_total;
        }
        $remainingSubtotal = round($remainingSubtotal, 4);

        if ($billedQty > ($remainingQty + 0.0001) || $billedSubtotal > ($remainingSubtotal + 1.0)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'GRN_LINKED_TO_SUPPLIER_BILL',
                'message' => "Cannot reverse {$grn->grn_number} because active or verified Supplier Bills on PO {$po->po_number} depend on this received quantity.",
            ];
        }

        return null;
    }

    private function postReversalJournal(
        string $tenantId,
        string $branchId,
        string $actorId,
        GoodsReceivedNote $grn,
        string $reason,
    ): ?JournalEntry {
        $original = JournalEntry::query()
            ->with('lines')
            ->where('tenant_id', $tenantId)
            ->where('source_type', 'GRN')
            ->where('source_id', $grn->id)
            ->first();

        if (! $original instanceof JournalEntry || $original->lines->isEmpty()) {
            return null;
        }

        $alreadyReversed = JournalEntry::query()
            ->where('tenant_id', $tenantId)
            ->where('reversal_of_journal_id', $original->id)
            ->exists();

        if ($alreadyReversed) {
            return null;
        }

        $reversedLines = $original->lines->map(static fn ($line): array => [
            'coa_id' => $line->coa_id,
            'debit' => (float) $line->credit,
            'credit' => (float) $line->debit,
            'memo' => "Reversal of {$grn->grn_number}: ".($line->memo ?? ''),
        ])->all();

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'REVERSAL',
            sourceId: $grn->id,
            description: sprintf('GRN Reversal %s (%s)', $grn->grn_number, $reason),
            lines: $reversedLines,
            reversalOfJournalId: $original->id,
        );
    }
}
