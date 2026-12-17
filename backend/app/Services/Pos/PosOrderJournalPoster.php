<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\JournalEntry;
use App\Models\PosOrder;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Carbon\CarbonInterface;

/**
 * Builds and posts balanced GL JournalEntries for POS sales (including split-tender multi-channel clearing)
 * and offline POS voids.
 */
final class PosOrderJournalPoster
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $resolvedPayments
     */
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
        array $resolvedPayments = [],
        float $loyaltyRedeemAmount = 0.0,
    ): ?JournalEntry {
        $journalLines = [];

        if ($resolvedPayments === []) {
            $fallbackCoa = match ($paymentMethod) {
                'CASH' => SystemCoaCatalog::CASH,
                'TRANSFER' => SystemCoaCatalog::BANK,
                default => SystemCoaCatalog::XENDIT_CLEARING,
            };
            $netAssetAmount = round(max(0.0, $totalAmount - $feeAmount), 4);
            if ($netAssetAmount > 0.0001) {
                $journalLines[] = [
                    'coa_code' => $fallbackCoa,
                    'debit' => $netAssetAmount,
                    'memo' => "POS {$paymentMethod} receipt {$receiptNumber}",
                ];
            }
            if ($feeAmount > 0.0001) {
                $journalLines[] = [
                    'coa_code' => SystemCoaCatalog::BANK_ADMIN_EXPENSE,
                    'debit' => $feeAmount,
                    'memo' => "Gateway MDR fee {$receiptNumber}",
                ];
            }
        } else {
            foreach ($resolvedPayments as $p) {
                $amt = round((float) ($p['amount'] ?? 0), 4);
                if ($amt <= 0.0001) {
                    continue;
                }
                $prebookedMdr = ! empty($p['is_mdr_booked_at_sale'])
                    ? round((float) ($p['mdr_amount'] ?? 0), 4)
                    : 0.0;
                $netDebit = round(max(0.0, $amt - $prebookedMdr), 4);
                $label = (string) ($p['channel_name'] ?? $p['payment_method'] ?? 'POS');
                $approvalSuffix = ! empty($p['approval_code']) ? " [Appr: {$p['approval_code']}]" : '';

                if ($netDebit > 0.0001) {
                    $line = [
                        'debit' => $netDebit,
                        'memo' => "POS {$label} receipt {$receiptNumber}{$approvalSuffix}",
                    ];
                    if (! empty($p['clearing_coa_id'])) {
                        $line['coa_id'] = (string) $p['clearing_coa_id'];
                    } else {
                        $line['coa_code'] = (string) ($p['clearing_coa_code'] ?? SystemCoaCatalog::XENDIT_CLEARING);
                    }
                    $journalLines[] = $line;
                }

                if ($prebookedMdr > 0.0001) {
                    $journalLines[] = [
                        'coa_code' => SystemCoaCatalog::BANK_ADMIN_EXPENSE,
                        'debit' => $prebookedMdr,
                        'memo' => "Gateway MDR fee {$label} {$receiptNumber}",
                    ];
                }
            }
        }

        $taxShortfall = 0.0;
        if ($totalAmount < $taxAmount && $loyaltyRedeemAmount > 0.0001) {
            $taxShortfall = round(min($loyaltyRedeemAmount, $taxAmount - $totalAmount), 4);
            if ($taxShortfall > 0.0001) {
                $journalLines[] = [
                    'coa_code' => SystemCoaCatalog::LOYALTY_POINTS_LIABILITY,
                    'debit' => $taxShortfall,
                    'memo' => "Release loyalty liability for output tax {$receiptNumber}",
                ];
            }
        }

        $revenueAmount = round(max(0.0, $totalAmount + $taxShortfall - $taxAmount), 4);
        if ($revenueAmount > 0.0001) {
            $journalLines[] = [
                'coa_code' => SystemCoaCatalog::SALES_REVENUE,
                'credit' => $revenueAmount,
                'memo' => "POS sales revenue {$receiptNumber}",
            ];
        }
        if ($taxAmount > 0.0001) {
            $journalLines[] = [
                'coa_code' => SystemCoaCatalog::VAT_OUTPUT,
                'credit' => $taxAmount,
                'memo' => "POS output tax {$receiptNumber}",
            ];
        }
        if ($totalCogs > 0.0001) {
            $roundedCogs = round($totalCogs, 4);
            $journalLines[] = ['coa_code' => SystemCoaCatalog::COGS, 'debit' => $roundedCogs, 'memo' => "POS COGS {$receiptNumber}"];
            $journalLines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'credit' => $roundedCogs, 'memo' => "POS inventory deduction {$receiptNumber}"];
        }

        if (count($journalLines) < 2) {
            return null;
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
        $order->loadMissing('payments');

        $revAmount = round(max(0.0, (float) $order->total_amount - (float) $order->tax_amount), 4);
        $taxAmount = round((float) $order->tax_amount, 4);

        $lines = [
            ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $revAmount, 'memo' => "Offline POS void {$order->receipt_number}"],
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
