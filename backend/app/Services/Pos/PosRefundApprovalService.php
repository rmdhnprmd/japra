<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Models\ApprovalItem;
use App\Models\PaymentTransaction;
use App\Models\PosRefund;
use App\Models\TenantPaymentConfig;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\MovingAverageValuationService;

/**
 * Executes approved or rejected Cross-Shift POS Refunds (gateway refund, stock restock, and GL reversal).
 */
final class PosRefundApprovalService
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly PaymentGatewayInterface $gateway,
    ) {}

    public function applyOutcome(ApprovalItem $item, string $outcome, User $taActor): void
    {
        $refund = PosRefund::query()
            ->where('tenant_id', $item->tenant_id)
            ->with(['lines', 'order.lines'])
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $refund instanceof PosRefund || $refund->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'REJECTED') {
            $refund->forceFill(['status' => 'REJECTED'])->save();

            return;
        }

        if ($outcome !== 'APPROVED') {
            return;
        }

        $xenditRefundId = null;
        if ($refund->refund_method === 'XENDIT_REFUND' && $refund->order !== null) {
            $tx = PaymentTransaction::query()
                ->where('tenant_id', $refund->tenant_id)
                ->where('pos_order_id', $refund->order->id)
                ->first();

            if ($tx instanceof PaymentTransaction) {
                $payCfg = TenantPaymentConfig::query()->where('tenant_id', $refund->tenant_id)->first();
                $gwRes = $this->gateway->refundPayment($tx->xendit_id, (float) $refund->refund_amount, $refund->reason, $payCfg?->xendit_sub_account_id);
                $xenditRefundId = $gwRes['refund_id'];
            }
        }

        $availableCost = 0.0;
        $quarantineCost = 0.0;

        foreach ($refund->lines as $rLine) {
            $origLine = $refund->order?->lines->firstWhere('id', $rLine->pos_order_line_id);
            $unitCost = $origLine ? (float) $origLine->cogs_unit_cost : 0.0;
            $lineCost = round((float) $rLine->base_qty * $unitCost, 4);

            if ($rLine->return_condition === 'AVAILABLE_STOCK') {
                $this->valuation->recordInbound(
                    tenantId: $refund->tenant_id,
                    branchId: $refund->branch_id,
                    productId: $rLine->product_id,
                    inQty: (float) $rLine->base_qty,
                    inUnitCost: $unitCost,
                    movementType: 'POS_REFUND',
                    referenceType: 'POS_REFUND',
                    referenceId: $refund->id,
                );
                $availableCost += $lineCost;
            } else {
                $quarantineCost += $lineCost;
            }
        }

        $refundAmount = round((float) $refund->refund_amount, 4);
        $taxReversal = round((float) $refund->tax_reversal_amount, 4);
        $salesReturn = round(max(0.0, $refundAmount - $taxReversal), 4);
        $creditCoa = match ($refund->refund_method) {
            'XENDIT_REFUND' => SystemCoaCatalog::XENDIT_CLEARING,
            'BANK_TRANSFER' => SystemCoaCatalog::BANK,
            default => SystemCoaCatalog::CASH,
        };

        $lines = [
            ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $salesReturn, 'memo' => "Cross-shift POS refund {$refund->refund_number}"],
        ];
        if ($taxReversal > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'debit' => $taxReversal, 'memo' => "Refund output tax reversal {$refund->refund_number}"];
        }
        $lines[] = ['coa_code' => $creditCoa, 'credit' => $refundAmount, 'memo' => "Refund payout {$refund->refund_method} ({$refund->refund_number})"];

        if ($availableCost > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => round($availableCost, 4), 'memo' => 'Returned items to available stock'];
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS, 'credit' => round($availableCost, 4), 'memo' => 'Reverse COGS for returned available stock'];
        }
        if ($quarantineCost > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY_SHRINKAGE, 'debit' => round($quarantineCost, 4), 'memo' => 'Damaged / quarantined return loss'];
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS, 'credit' => round($quarantineCost, 4), 'memo' => 'Reverse COGS for damaged quarantine return'];
        }

        $je = $this->ledger->post(
            tenantId: $refund->tenant_id,
            branchId: $refund->branch_id,
            actorId: $taActor->id,
            sourceType: 'POS_REFUND',
            sourceId: $refund->id,
            description: "Cross-Shift POS Refund {$refund->refund_number}",
            lines: $lines,
        );

        $refund->forceFill([
            'status' => 'PROCESSED',
            'approved_by' => $taActor->id,
            'reversal_journal_entry_id' => $je->id,
            'xendit_refund_id' => $xenditRefundId,
            'processed_at' => now(),
        ])->save();
    }
}
