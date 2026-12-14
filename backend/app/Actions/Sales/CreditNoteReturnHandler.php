<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\CreditNoteLine;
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
 * Handles physical return receipt for APPROVED Credit Notes: inventory restoration and COGS reversal GL.
 */
final class CreditNoteReturnHandler
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly CreditNoteSupport $cnSupport,
    ) {}

    /**
     * Warehouse receives physical goods returned on an APPROVED Credit Note (PRD 19 §6.3).
     *
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function receiveReturn(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        if ($cn->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $cn->branch_id)];
        }

        if ($cn->status !== 'APPROVED') {
            return $this->cnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CN_NOT_APPROVED', 'Credit Note must be APPROVED before receiving returned inventory.');
        }

        if ($cn->return_received_at !== null) {
            return $this->cnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CN_RETURN_ALREADY_RECEIVED', 'Physical return for this Credit Note has already been recorded.');
        }

        if ($cn->created_by === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($cn->created_by, $actor->id)];
        }

        try {
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $cn, $ipAddress): array {
                $lockedCn = CreditNote::query()
                    ->with('lines')
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($cn->id);

                if (! $lockedCn instanceof CreditNote || $lockedCn->status !== 'APPROVED') {
                    return $this->cnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CN_NOT_APPROVED', 'Credit Note must be APPROVED before receiving returned inventory.');
                }

                if ($lockedCn->return_received_at !== null) {
                    return $this->cnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CN_RETURN_ALREADY_RECEIVED', 'Physical return for this Credit Note has already been recorded.');
                }

                $restoredCostTotal = $this->restoreAvailableStock($tenant->id, $branch->id, $lockedCn);

                $lockedCn->forceFill([
                    'return_received_by' => $actor->id,
                    'return_received_at' => now(),
                ])->save();

                if ($restoredCostTotal >= 0.0001) {
                    $val = round($restoredCostTotal, 4);
                    $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'CREDIT_NOTE_RETURN',
                        sourceId: $lockedCn->id,
                        description: "Sales Return Stock Receipt {$lockedCn->cn_number}",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => $val, 'memo' => "Return to stock {$lockedCn->cn_number}"],
                            ['coa_code' => SystemCoaCatalog::COGS, 'credit' => $val, 'memo' => "COGS reversal {$lockedCn->cn_number}"],
                        ],
                    );
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CREDIT_NOTE_RETURN_RECEIVED',
                    targetType: 'credit_note',
                    targetId: $lockedCn->id,
                    auditMetadata: ['cn_number' => $lockedCn->cn_number, 'inventory_restored' => round($restoredCostTotal, 4)],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'credit_note' => $this->cnSupport->freshCreditNote($lockedCn)];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }

    private function restoreAvailableStock(string $tenantId, string $branchId, CreditNote $lockedCn): float
    {
        $restoredCostTotal = 0.0;
        $sortedLines = $lockedCn->lines->sortBy(
            static fn (CreditNoteLine $line): string => sprintf('%s:%s', (string) ($line->product_id ?? ''), (string) $line->id),
        );

        foreach ($sortedLines as $line) {
            if ($line->return_condition !== 'AVAILABLE' || $line->product_id === null) {
                continue;
            }

            $stock = $this->valuation->lockOrCreateStock($tenantId, $branchId, $line->product_id);
            $unitCost = (float) $stock->avg_unit_cost > 0 ? (float) $stock->avg_unit_cost : (float) $line->unit_price;
            $inbound = $this->valuation->recordInbound(
                tenantId: $tenantId,
                branchId: $branchId,
                productId: $line->product_id,
                inQty: (float) $line->qty,
                inUnitCost: $unitCost,
                movementType: 'SALES_RETURN',
                referenceType: 'CREDIT_NOTE',
                referenceId: $lockedCn->id,
            );
            $restoredCostTotal += $inbound['inventory_value_added'];
        }

        return $restoredCostTotal;
    }
}
