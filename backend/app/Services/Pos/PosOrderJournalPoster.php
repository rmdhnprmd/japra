<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\JournalEntry;
use App\Models\PosOrder;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Carbon\CarbonInterface;

/**
 * Builds and posts balanced GL JournalEntries for POS sales and offline POS voids.
 */
final class PosOrderJournalPoster
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    public function postSaleJournal(
        string $tenantId,
        string $branchId,
        string $actorId,
        string $orderId,
        string $receiptNumber,
        string $paymentMethod,
        float $totalAmount,
        float $taxAmount,
        float $feeAmount,
        float $totalCogs,
        CarbonInterface $postingDate,
        ?string $idempotencyKey = null,
    ): JournalEntry {
        $revenueAmount = round(max(0.0, $totalAmount - $taxAmount), 4);
        $assetCoa = $paymentMethod === 'CASH' ? SystemCoaCatalog::CASH : SystemCoaCatalog::XENDIT_CLEARING;
        $netAssetAmount = round(max(0.0, $totalAmount - $feeAmount), 4);

        $journalLines = [
            ['coa_code' => $assetCoa, 'debit' => $netAssetAmount, 'memo' => "POS {$paymentMethod} receipt {$receiptNumber}"],
        ];
        if ($feeAmount > 0.0001) {
            $journalLines[] = ['coa_code' => SystemCoaCatalog::BANK_ADMIN_EXPENSE, 'debit' => $feeAmount, 'memo' => "Gateway MDR fee {$receiptNumber}"];
        }
        if ($revenueAmount > 0.0001) {
            $journalLines[] = ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => $revenueAmount, 'memo' => "POS sales revenue {$receiptNumber}"];
        }
        if ($taxAmount > 0.0001) {
            $journalLines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'credit' => $taxAmount, 'memo' => "POS output tax {$receiptNumber}"];
        }
        if ($totalCogs > 0.0001) {
            $roundedCogs = round($totalCogs, 4);
            $journalLines[] = ['coa_code' => SystemCoaCatalog::COGS, 'debit' => $roundedCogs, 'memo' => "POS COGS {$receiptNumber}"];
            $journalLines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'credit' => $roundedCogs, 'memo' => "POS inventory deduction {$receiptNumber}"];
        }

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'POS_ORDER',
            sourceId: $orderId,
            description: "POS Sale {$receiptNumber} ({$paymentMethod})",
            lines: $journalLines,
            postingDate: $postingDate,
            idempotencyKey: $idempotencyKey,
        );
    }

    public function postVoidReversal(
        string $tenantId,
        string $branchId,
        string $actorId,
        PosOrder $order,
        float $totalCogs,
    ): JournalEntry {
        $revAmount = round(max(0.0, (float) $order->total_amount - (float) $order->tax_amount), 4);
        $taxAmount = round((float) $order->tax_amount, 4);
        $creditCoa = $order->payment_method === 'CASH' ? SystemCoaCatalog::CASH : SystemCoaCatalog::XENDIT_CLEARING;

        $lines = [
            ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $revAmount, 'memo' => "Offline POS void {$order->receipt_number}"],
        ];
        if ($taxAmount > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'debit' => $taxAmount, 'memo' => "Void tax reversal {$order->receipt_number}"];
        }
        $lines[] = ['coa_code' => $creditCoa, 'credit' => (float) $order->total_amount, 'memo' => "Refund voided {$order->payment_method} {$order->receipt_number}"];
        if ($totalCogs > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => round($totalCogs, 4), 'memo' => 'Restocked voided POS items'];
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS, 'credit' => round($totalCogs, 4), 'memo' => 'COGS reversal on POS void'];
        }

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'POS_VOID',
            sourceId: $order->id,
            description: "POS Void {$order->receipt_number}",
            lines: $lines,
        );
    }
}
