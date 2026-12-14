<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\DebitNote;
use App\Models\DebitNoteLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles physical outbound stock dispatch for APPROVED Physical Return Debit Notes.
 */
final class DebitNoteReturnHandler
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly DebitNoteSupport $dnSupport,
    ) {}

    /**
     * Warehouse dispatches returned goods back to supplier on an APPROVED PHYSICAL_RETURN Debit Note.
     *
     * @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function dispatchReturn(Tenant $tenant, Branch $branch, User $actor, DebitNote $dn, ?string $ipAddress = null): array
    {
        if ($precheckError = $this->dispatchEligibilityError($branch, $actor, $dn)) {
            return $precheckError;
        }

        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $dn, $ipAddress): array {
                $lockedDn = DebitNote::query()
                    ->with('lines')
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($dn->id);

                if (! $lockedDn instanceof DebitNote) {
                    return $this->dnSupport->fail(Response::HTTP_NOT_FOUND, 'DN_NOT_FOUND', 'Debit Note not found.');
                }

                if ($lockedError = $this->dispatchEligibilityError($branch, $actor, $lockedDn)) {
                    return $lockedError;
                }

                $inventoryValueRemovedTotal = $this->deductReturnedStock($tenant->id, $branch->id, $lockedDn);
                $val = round($inventoryValueRemovedTotal, 4);

                $je = $val >= 0.0001
                    ? $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'DEBIT_NOTE_RETURN',
                        sourceId: $lockedDn->id,
                        description: "Purchase Return Dispatch {$lockedDn->dn_number}",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::GRN_CLEARING, 'debit' => $val, 'memo' => "Return clearing {$lockedDn->dn_number}"],
                            ['coa_code' => SystemCoaCatalog::INVENTORY, 'credit' => $val, 'memo' => "Inventory outbound return {$lockedDn->dn_number}"],
                        ],
                    )
                    : null;

                $lockedDn->forceFill([
                    'return_dispatched_by' => $actor->id,
                    'return_dispatched_at' => now(),
                    'return_journal_entry_id' => $je?->id,
                    'inventory_value_removed' => number_format($val, 4, '.', ''),
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'DEBIT_NOTE_RETURN_DISPATCHED',
                    targetType: 'debit_note',
                    targetId: $lockedDn->id,
                    auditMetadata: [
                        'dn_number' => $lockedDn->dn_number,
                        'inventory_value_removed' => $val,
                        'journal_entry_id' => $je?->id,
                    ],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'debit_note' => $this->dnSupport->freshDebitNote($lockedDn)];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\DomainException $e) {
            return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_INSUFFICIENT_STOCK', $e->getMessage());
        }
    }

    /** @return ?array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} */
    private function dispatchEligibilityError(Branch $branch, User $actor, DebitNote $dn): ?array
    {
        if ($dn->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $dn->branch_id)];
        }
        if ($dn->status !== 'APPROVED') {
            return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_NOT_APPROVED', 'Debit Note must be APPROVED before dispatching returned inventory.');
        }
        if (! $this->dnSupport->needsPhysicalDispatch($dn)) {
            return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_NO_PHYSICAL_RETURN', 'Price adjustment Debit Notes do not require physical stock dispatch.');
        }
        if ($dn->return_dispatched_at !== null) {
            return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_ALREADY_DISPATCHED', 'Physical return for this Debit Note has already been dispatched.');
        }
        if ($dn->created_by === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($dn->created_by, $actor->id)];
        }

        return null;
    }

    private function deductReturnedStock(string $tenantId, string $branchId, DebitNote $lockedDn): float
    {
        $inventoryValueRemovedTotal = 0.0;
        $sortedLines = $lockedDn->lines->sortBy(
            static fn (DebitNoteLine $l): string => sprintf('%s:%s', (string) ($l->product_id ?? ''), (string) $l->id),
        );

        foreach ($sortedLines as $line) {
            if ($line->product_id === null) {
                continue;
            }
            $conversion = max(0.0001, (float) $line->conversion_to_base);
            $baseQty = round((float) $line->qty * $conversion, 4);
            $baseUnitCost = round(max(0.0, (float) $line->unit_price) / $conversion, 4);

            $rev = $this->valuation->recordInboundReversal(
                tenantId: $tenantId,
                branchId: $branchId,
                productId: $line->product_id,
                outQty: $baseQty,
                originalUnitCost: $baseUnitCost,
                movementType: 'PURCHASE_RETURN',
                referenceType: 'DEBIT_NOTE',
                referenceId: $lockedDn->id,
            );
            $inventoryValueRemovedTotal += $rev['inventory_value_removed'];
        }

        return $inventoryValueRemovedTotal;
    }
}
