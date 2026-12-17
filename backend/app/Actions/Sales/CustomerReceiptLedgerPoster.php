<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\CashBankAccount;
use App\Models\Customer;
use App\Models\JournalEntry;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\TaxMapping;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Builds and posts balanced IDR functional-currency GL journals for standalone Customer Receipts & Deposits,
 * supporting AR PPh 23 / PPh 4(2) withholding tax (Prepaid Tax) and Realized FX Gain (4205) / Loss (6108).
 */
final class CustomerReceiptLedgerPoster
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    /**
     * @param  list<array{sales_invoice_id: string, amount: float}>  $allocations
     * @param  Collection<string, SalesInvoice>  $lockedInvoices
     * @return array{journal: JournalEntry, realized_fx_gain_loss: float, base_received_amount: float, base_pph_amount: float}
     */
    public function post(
        Tenant $tenant,
        string $branchId,
        User $actor,
        Customer $customer,
        CashBankAccount $account,
        ?SalesOrder $linkedOrder,
        string $receiptId,
        string $receiptNumber,
        string $receiptType,
        string $paymentDate,
        string $reference,
        float $receivedAmount,
        float $unallocatedAmount,
        array $allocations,
        Collection $lockedInvoices,
        string $currencyCode = 'IDR',
        float $exchangeRate = 1.0,
        float $pphWithheldAmount = 0.0,
        ?string $pphTaxCategory = null,
    ): array {
        $normCurrency = strtoupper(trim($currencyCode ?: 'IDR'));
        $rate = $normCurrency === 'IDR' ? 1.0 : max(0.000001, $exchangeRate);
        $baseReceived = round($receivedAmount * $rate, 4);
        $basePph = $pphWithheldAmount >= 0.0001 ? round($pphWithheldAmount * $rate, 4) : 0.0;

        $glLines = [
            [
                'coa_id' => $account->coa_id,
                'debit' => $baseReceived,
                'memo' => "Customer receipt {$receiptNumber} ({$normCurrency} {$receivedAmount} @ {$rate}, {$reference})",
            ],
        ];

        if ($basePph >= 0.0001) {
            $category = strtoupper(trim((string) ($pphTaxCategory ?: 'PPH_23')));
            $prepaidLine = $this->resolvePrepaidTaxDebitLine($tenant->id, $category, $basePph, $receiptNumber);
            $glLines[] = $prepaidLine;
        }

        $totalBookedArIdr = 0.0;

        foreach ($allocations as $item) {
            /** @var SalesInvoice $inv */
            $inv = $lockedInvoices->get($item['sales_invoice_id']);
            $invCurrency = strtoupper(trim((string) ($inv->currency_code ?: 'IDR')));
            $invRate = $invCurrency === 'IDR' ? 1.0 : max(0.000001, (float) ($inv->exchange_rate ?: 1.0));

            $bookingBase = round($item['amount'] * $invRate, 4);
            $totalBookedArIdr += $bookingBase;

            $glLines[] = [
                'coa_code' => SystemCoaCatalog::AR,
                'credit' => $bookingBase,
                'memo' => "AR allocation {$inv->invoice_number} ({$receiptNumber})",
            ];
        }

        $baseUnallocated = 0.0;
        if ($unallocatedAmount >= 0.0001) {
            $baseUnallocated = round($unallocatedAmount * $rate, 4);
            $creditMemo = $receiptType === 'CUSTOMER_DEPOSIT'
                ? ($linkedOrder instanceof SalesOrder
                    ? "Customer deposit {$receiptNumber} for {$linkedOrder->so_number}"
                    : "Customer deposit {$receiptNumber}")
                : "Customer overpayment credit {$receiptNumber}";

            $glLines[] = [
                'coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY,
                'credit' => $baseUnallocated,
                'memo' => $creditMemo,
            ];
        }

        // Reconcile exact residual against realized FX so Debits === Credits to 4 decimal places
        $realizedFx = round(($baseReceived + $basePph) - $totalBookedArIdr - $baseUnallocated, 4);

        if ($realizedFx > 0.0001) {
            $glLines[] = [
                'coa_code' => SystemCoaCatalog::FX_GAIN,
                'credit' => $realizedFx,
                'memo' => "Realized FX gain on receipt {$receiptNumber} ({$normCurrency})",
            ];
        } elseif ($realizedFx < -0.0001) {
            $glLines[] = [
                'coa_code' => SystemCoaCatalog::FX_LOSS,
                'debit' => abs($realizedFx),
                'memo' => "Realized FX loss on receipt {$receiptNumber} ({$normCurrency})",
            ];
        }

        $glDescription = match ($receiptType) {
            'CUSTOMER_DEPOSIT' => sprintf(
                'Customer Deposit %s — %s%s (%s)',
                $receiptNumber,
                $customer->name,
                $linkedOrder instanceof SalesOrder ? " [{$linkedOrder->so_number}]" : '',
                $reference,
            ),
            'MULTI_INVOICE' => sprintf(
                'Multi-Invoice Receipt %s — %s (%d invoices, %s)',
                $receiptNumber,
                $customer->name,
                count($allocations),
                $reference,
            ),
            default => sprintf(
                'Customer Receipt %s — %s (%s)',
                $receiptNumber,
                $customer->name,
                $reference,
            ),
        };

        $journal = $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $branchId,
            actorId: $actor->id,
            sourceType: 'CUSTOMER_RECEIPT',
            sourceId: $receiptId,
            description: $glDescription,
            lines: $glLines,
            postingDate: Carbon::parse($paymentDate),
            currencyCode: $normCurrency,
            exchangeRate: $rate,
        );

        return [
            'journal' => $journal,
            'realized_fx_gain_loss' => $realizedFx,
            'base_received_amount' => $baseReceived,
            'base_pph_amount' => $basePph,
        ];
    }

    /**
     * @return array{coa_id?: string, coa_code?: string, debit: float, memo: string}
     */
    private function resolvePrepaidTaxDebitLine(string $tenantId, string $category, float $basePph, string $receiptNumber): array
    {
        $mapping = TaxMapping::query()
            ->where('tenant_id', $tenantId)
            ->where('tax_category', $category)
            ->where('is_active', true)
            ->whereNotNull('coa_prepaid_id')
            ->first();

        $memo = "Prepaid {$category} withheld on {$receiptNumber}";
        if ($mapping instanceof TaxMapping && $mapping->coa_prepaid_id !== null) {
            return [
                'coa_id' => $mapping->coa_prepaid_id,
                'debit' => $basePph,
                'memo' => $memo,
            ];
        }

        return [
            'coa_code' => $category === 'PPH_4_2' ? SystemCoaCatalog::PREPAID_PPH_4_2 : SystemCoaCatalog::PREPAID_PPH_23,
            'debit' => $basePph,
            'memo' => $memo,
        ];
    }
}
