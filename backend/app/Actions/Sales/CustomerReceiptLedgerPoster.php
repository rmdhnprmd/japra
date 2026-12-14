<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\CashBankAccount;
use App\Models\Customer;
use App\Models\JournalEntry;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Builds and posts balanced GL journals for standalone Customer Receipts & Deposits.
 */
final class CustomerReceiptLedgerPoster
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    /**
     * @param  list<array{sales_invoice_id: string, amount: float}>  $allocations
     * @param  Collection<string, SalesInvoice>  $lockedInvoices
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
    ): JournalEntry {
        $glLines = [
            [
                'coa_id' => $account->coa_id,
                'debit' => $receivedAmount,
                'memo' => "Customer receipt {$receiptNumber} ({$reference})",
            ],
        ];

        foreach ($allocations as $item) {
            /** @var SalesInvoice $inv */
            $inv = $lockedInvoices->get($item['sales_invoice_id']);
            $glLines[] = [
                'coa_code' => SystemCoaCatalog::AR,
                'credit' => $item['amount'],
                'memo' => "AR allocation {$inv->invoice_number} ({$receiptNumber})",
            ];
        }

        if ($unallocatedAmount >= 0.0001) {
            $creditMemo = $receiptType === 'CUSTOMER_DEPOSIT'
                ? ($linkedOrder instanceof SalesOrder
                    ? "Customer deposit {$receiptNumber} for {$linkedOrder->so_number}"
                    : "Customer deposit {$receiptNumber}")
                : "Customer overpayment credit {$receiptNumber}";

            $glLines[] = [
                'coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY,
                'credit' => $unallocatedAmount,
                'memo' => $creditMemo,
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

        return $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $branchId,
            actorId: $actor->id,
            sourceType: 'CUSTOMER_RECEIPT',
            sourceId: $receiptId,
            description: $glDescription,
            lines: $glLines,
            postingDate: Carbon::parse($paymentDate),
        );
    }
}
