<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\CashBankAccount;
use App\Models\JournalEntry;
use App\Models\PurchaseOrder;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Builds and posts balanced GL journals for standalone AP Payments & Supplier Deposits.
 */
final class ApPaymentLedgerPoster
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    /**
     * @param  list<array{supplier_bill_id: string, amount: float}>  $allocations
     * @param  Collection<string, SupplierBill>  $lockedBills
     */
    public function post(
        Tenant $tenant,
        string $branchId,
        User $actor,
        Supplier $supplier,
        CashBankAccount $account,
        ?PurchaseOrder $linkedPo,
        string $paymentId,
        string $paymentNumber,
        string $paymentType,
        string $paymentDate,
        string $reference,
        float $paidAmount,
        float $unallocatedAmount,
        array $allocations,
        Collection $lockedBills,
    ): JournalEntry {
        $glLines = [];

        foreach ($allocations as $item) {
            /** @var SupplierBill $bill */
            $bill = $lockedBills->get($item['supplier_bill_id']);
            $glLines[] = [
                'coa_code' => SystemCoaCatalog::AP,
                'debit' => $item['amount'],
                'memo' => "AP allocation {$bill->bill_number} ({$paymentNumber})",
            ];
        }

        if ($unallocatedAmount >= 0.0001) {
            $creditMemo = $paymentType === 'SUPPLIER_DEPOSIT'
                ? ($linkedPo instanceof PurchaseOrder
                    ? "Supplier deposit {$paymentNumber} for {$linkedPo->po_number}"
                    : "Supplier deposit {$paymentNumber}")
                : "Supplier overpayment receivable {$paymentNumber}";

            $glLines[] = [
                'coa_code' => SystemCoaCatalog::SUPPLIER_OVERPAYMENT_RECEIVABLE,
                'debit' => $unallocatedAmount,
                'memo' => $creditMemo,
            ];
        }

        $glLines[] = [
            'coa_id' => $account->coa_id,
            'credit' => $paidAmount,
            'memo' => "Paid {$paymentNumber} from {$account->name} ({$reference})",
        ];

        $glDescription = match ($paymentType) {
            'SUPPLIER_DEPOSIT' => sprintf(
                'Supplier Deposit %s — %s%s (%s)',
                $paymentNumber,
                $supplier->name,
                $linkedPo instanceof PurchaseOrder ? " [{$linkedPo->po_number}]" : '',
                $reference,
            ),
            'MULTI_BILL' => sprintf(
                'Multi-Bill AP Payment %s — %s (%d bills, %s)',
                $paymentNumber,
                $supplier->name,
                count($allocations),
                $reference,
            ),
            default => sprintf(
                'AP Payment %s — %s (%s)',
                $paymentNumber,
                $supplier->name,
                $reference,
            ),
        };

        return $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $branchId,
            actorId: $actor->id,
            sourceType: 'AP_PAYMENT',
            sourceId: $paymentId,
            description: $glDescription,
            lines: $glLines,
            postingDate: Carbon::parse($paymentDate),
        );
    }
}
