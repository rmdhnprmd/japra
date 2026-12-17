<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\JournalEntry;
use App\Models\PosOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\InventoryValuationStrategy;

/**
 * Restocks inventory valuation and posts the reversal journal entry for a Same-Shift POS Void
 * across single or split-tender payment channels.
 */
final class PosVoidAccountingService
{
    public function __construct(
        private readonly InventoryValuationStrategy $valuation,
        private readonly LedgerPostingService $ledger,
    ) {}

    public function restockAndPostJournal(Tenant $tenant, Branch $branch, User $authorizer, PosOrder $order): JournalEntry
    {
        $order->loadMissing('payments');

        $totalCogs = 0.0;
        foreach ($order->lines as $line) {
            $this->valuation->recordInbound(
                tenantId: $tenant->id,
                branchId: $branch->id,
                productId: $line->product_id,
                inQty: (float) $line->base_qty,
                inUnitCost: (float) $line->cogs_unit_cost,
                movementType: 'POS_VOID',
                referenceType: 'POS_ORDER',
                referenceId: $order->id,
            );
            $totalCogs += round((float) $line->base_qty * (float) $line->cogs_unit_cost, 4);
        }

        $revAmount = round(max(0.0, (float) $order->total_amount - (float) $order->tax_amount), 4);
        $taxAmount = round((float) $order->tax_amount, 4);

        $lines = [
            ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $revAmount, 'memo' => "Same-shift POS void {$order->receipt_number}"],
        ];
        if ($taxAmount > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'debit' => $taxAmount, 'memo' => "Void tax reversal {$order->receipt_number}"];
        }

        if ($order->payments->isNotEmpty()) {
            $credited = 0.0;
            $paymentRows = $order->payments->values();
            $lastIndex = $paymentRows->count() - 1;

            foreach ($paymentRows as $idx => $payment) {
                $amt = $idx === $lastIndex
                    ? round(max(0.0, (float) $order->total_amount - $credited), 4)
                    : round((float) $payment->amount, 4);
                if ($amt <= 0.0001) {
                    continue;
                }
                $credited = round($credited + $amt, 4);
                $line = [
                    'credit' => $amt,
                    'memo' => "Refund voided {$payment->payment_method} {$order->receipt_number}",
                ];
                if ($payment->clearing_coa_id !== null) {
                    $line['coa_id'] = $payment->clearing_coa_id;
                } else {
                    $line['coa_code'] = match ($payment->payment_method) {
                        'CASH' => SystemCoaCatalog::CASH,
                        'TRANSFER' => SystemCoaCatalog::BANK,
                        default => SystemCoaCatalog::XENDIT_CLEARING,
                    };
                }
                $lines[] = $line;
            }
        } else {
            $creditCoa = match ($order->payment_method) {
                'CASH' => SystemCoaCatalog::CASH,
                'TRANSFER' => SystemCoaCatalog::BANK,
                default => SystemCoaCatalog::XENDIT_CLEARING,
            };
            $lines[] = ['coa_code' => $creditCoa, 'credit' => (float) $order->total_amount, 'memo' => "Refund voided {$order->payment_method} {$order->receipt_number}"];
        }

        if ($totalCogs > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => round($totalCogs, 4), 'memo' => 'Restock voided POS items'];
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS, 'credit' => round($totalCogs, 4), 'memo' => 'Reverse COGS on POS void'];
        }

        return $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $authorizer->id,
            sourceType: 'POS_VOID',
            sourceId: $order->id,
            description: "Same-Shift POS Void {$order->receipt_number}",
            lines: $lines,
        );
    }
}
