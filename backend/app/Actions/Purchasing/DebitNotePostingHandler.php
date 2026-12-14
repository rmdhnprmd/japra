<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\DebitNote;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Accountant AP debit/credit GL posting, SoD enforcement, and Supplier Bill settlement sync for Debit Notes.
 */
final class DebitNotePostingHandler
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly DebitNoteSupport $dnSupport,
    ) {}

    /**
     * Accountant posts AP debit / supplier credit GL entry on an APPROVED Debit Note.
     *
     * @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function postAdjustment(Tenant $tenant, Branch $branch, User $actor, DebitNote $dn, ?string $ipAddress = null): array
    {
        if ($precheckError = $this->postingEligibilityError($branch, $actor, $dn)) {
            return $precheckError;
        }

        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $dn, $ipAddress): array {
                $lockedBill = $this->dnSupport->lockBill($tenant->id, $dn->supplier_bill_id);
                $lockedDn = DebitNote::query()
                    ->with(['lines', 'supplierBill'])
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($dn->id);

                if (! $lockedDn instanceof DebitNote) {
                    return $this->dnSupport->fail(Response::HTTP_NOT_FOUND, 'DN_NOT_FOUND', 'Debit Note not found.');
                }

                if ($lockedError = $this->postingEligibilityError($branch, $actor, $lockedDn)) {
                    return $lockedError;
                }

                if ($lockedDn->supplier_bill_id !== null && ! $lockedBill instanceof SupplierBill) {
                    $lockedBill = $this->dnSupport->lockBill($tenant->id, $lockedDn->supplier_bill_id);
                }

                ['subtotal' => $subtotal, 'tax' => $tax, 'total' => $total] = $this->computeBreakdown($lockedDn);
                $apDebitedAmount = 0.0;
                $supplierCreditAmount = $total;

                if ($lockedDn->supplier_bill_id !== null) {
                    if (! $this->dnSupport->isDebitableBill($lockedBill)) {
                        return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'BILL_NOT_DEBITABLE', 'Cannot post Debit Note on unverified or cancelled Supplier Bill.');
                    }

                    $alreadyPaid = max(0.0, round((float) $lockedBill->paid_amount, 4));
                    $alreadyDebited = max(0.0, round((float) $lockedBill->debited_amount, 4));
                    $remainingDebitable = max(0.0, round((float) $lockedBill->total_amount - $alreadyDebited, 4));
                    if ($total > $remainingDebitable + 0.0001) {
                        return $this->dnSupport->exceedsBalanceError($total, $remainingDebitable);
                    }

                    $openApBefore = max(0.0, round((float) $lockedBill->total_amount - $alreadyPaid - $alreadyDebited, 4));
                    $apDebitedAmount = min($total, $openApBefore);
                    $supplierCreditAmount = max(0.0, round($total - $apDebitedAmount, 4));
                }

                $glLines = $this->buildGlLines($lockedDn, $subtotal, $tax, $apDebitedAmount, $supplierCreditAmount);
                $je = count($glLines) >= 2
                    ? $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'DEBIT_NOTE',
                        sourceId: $lockedDn->id,
                        description: "Debit Note AP adjustment {$lockedDn->dn_number}",
                        lines: $glLines,
                    )
                    : null;

                $lockedDn->forceFill([
                    'status' => 'POSTED',
                    'ap_debited_amount' => number_format($apDebitedAmount, 4, '.', ''),
                    'supplier_credit_amount' => number_format($supplierCreditAmount, 4, '.', ''),
                    'supplier_credit_remaining' => number_format($supplierCreditAmount, 4, '.', ''),
                    'posted_by' => $actor->id,
                    'posted_at' => now(),
                    'reversal_journal_entry_id' => $je?->id,
                ])->save();

                if ($lockedBill instanceof SupplierBill) {
                    $this->syncBillSettlement($lockedBill, $total);
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'DEBIT_NOTE_POSTED',
                    targetType: 'debit_note',
                    targetId: $lockedDn->id,
                    auditMetadata: [
                        'dn_number' => $lockedDn->dn_number,
                        'total_amount' => $total,
                        'ap_debited_amount' => $apDebitedAmount,
                        'supplier_credit_amount' => $supplierCreditAmount,
                        'journal_entry_id' => $je?->id,
                    ],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'debit_note' => $this->dnSupport->freshDebitNote($lockedDn)];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }

    /** @return ?array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} */
    private function postingEligibilityError(Branch $branch, User $actor, DebitNote $dn): ?array
    {
        if ($dn->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $dn->branch_id)];
        }
        if ($dn->status !== 'APPROVED') {
            return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_NOT_APPROVED', 'Debit Note must be APPROVED before posting AP adjustment.');
        }
        if ($dn->created_by === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($dn->created_by, $actor->id)];
        }
        if ($this->dnSupport->needsPhysicalDispatch($dn) && $dn->return_dispatched_at === null) {
            return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'RETURN_DISPATCH_REQUIRED', 'Warehouse must dispatch returned physical goods before posting Debit Note AP adjustment.');
        }

        return null;
    }

    /** @return array{subtotal: float, tax: float, total: float} */
    private function computeBreakdown(DebitNote $lockedDn): array
    {
        $subtotal = round((float) $lockedDn->subtotal, 4);
        $total = round((float) $lockedDn->total_amount, 4);
        $tax = max(0.0, round($total - $subtotal, 4));
        if ($subtotal > $total) {
            $subtotal = $total;
            $tax = 0.0;
        }

        return ['subtotal' => $subtotal, 'tax' => $tax, 'total' => $total];
    }

    /** @return list<array<string, mixed>> */
    private function buildGlLines(DebitNote $lockedDn, float $subtotal, float $tax, float $apDebitedAmount, float $supplierCreditAmount): array
    {
        $glLines = [];
        if ($apDebitedAmount >= 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::AP, 'debit' => $apDebitedAmount, 'memo' => "AP debit note {$lockedDn->dn_number}"];
        }
        if ($supplierCreditAmount >= 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::SUPPLIER_OVERPAYMENT_RECEIVABLE, 'debit' => $supplierCreditAmount, 'memo' => "Supplier credit receivable {$lockedDn->dn_number}"];
        }

        if ($this->dnSupport->needsPhysicalDispatch($lockedDn)) {
            $inventoryRemoved = round((float) $lockedDn->inventory_value_removed, 4);
            if ($inventoryRemoved >= 0.0001) {
                $glLines[] = ['coa_code' => SystemCoaCatalog::GRN_CLEARING, 'credit' => $inventoryRemoved, 'memo' => "Clear purchase return {$lockedDn->dn_number}"];
            }
            $variance = round($subtotal - $inventoryRemoved, 4);
            if ($variance >= 0.0001) {
                $glLines[] = ['coa_code' => SystemCoaCatalog::COGS_VARIANCE, 'credit' => $variance, 'memo' => "Return valuation variance {$lockedDn->dn_number}"];
            } elseif ($variance <= -0.0001) {
                $glLines[] = ['coa_code' => SystemCoaCatalog::COGS_VARIANCE, 'debit' => abs($variance), 'memo' => "Return valuation variance {$lockedDn->dn_number}"];
            }
        } elseif ($subtotal >= 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::COGS_VARIANCE, 'credit' => $subtotal, 'memo' => "Purchase price adjustment {$lockedDn->dn_number}"];
        }

        if ($tax >= 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::VAT_INPUT, 'credit' => $tax, 'memo' => "VAT input reversal {$lockedDn->dn_number}"];
        }

        return $glLines;
    }

    private function syncBillSettlement(SupplierBill $lockedBill, float $total): void
    {
        $newDebited = round((float) $lockedBill->debited_amount + $total, 4);
        $settled = ((float) $lockedBill->paid_amount + $newDebited + 0.0001) >= (float) $lockedBill->total_amount;
        $lockedBill->forceFill([
            'debited_amount' => number_format($newDebited, 4, '.', ''),
            'status' => $settled ? 'PAID' : $lockedBill->status,
            'paid_at' => $settled ? ($lockedBill->paid_at ?? now()) : $lockedBill->paid_at,
        ])->save();
    }
}
