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
use App\Services\Purchasing\WithholdingTaxResolverService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Builds and posts balanced IDR functional-currency GL journals for standalone AP Payments & Supplier Deposits,
 * supporting Withholding Tax PPh 23 / 4(2) / 22 payable credit and Realized FX Gain (4205) / Loss (6108).
 */
final class ApPaymentLedgerPoster
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly WithholdingTaxResolverService $withholdingResolver,
    ) {}

    /**
     * @param  list<array{supplier_bill_id: string, amount: float}>  $allocations
     * @param  Collection<string, SupplierBill>  $lockedBills
     * @return array{journal: JournalEntry, realized_fx_gain_loss: float, base_paid_amount: float, base_pph_amount: float}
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
        string $currencyCode = 'IDR',
        float $exchangeRate = 1.0,
        float $pphWithheldAmount = 0.0,
        ?string $pphCategory = null,
        ?string $pphMappingId = null,
    ): array {
        $normCurrency = strtoupper(trim($currencyCode ?: 'IDR'));
        $rate = $normCurrency === 'IDR' ? 1.0 : max(0.000001, $exchangeRate);
        $basePaid = round($paidAmount * $rate, 4);

        $glLines = [];
        $totalBookedApIdr = 0.0;

        foreach ($allocations as $item) {
            /** @var SupplierBill $bill */
            $bill = $lockedBills->get($item['supplier_bill_id']);
            $billCurrency = strtoupper(trim((string) ($bill->currency_code ?: 'IDR')));
            $billRate = $billCurrency === 'IDR' ? 1.0 : max(0.000001, (float) ($bill->exchange_rate ?: 1.0));

            $bookingBase = round($item['amount'] * $billRate, 4);
            $totalBookedApIdr += $bookingBase;

            $glLines[] = [
                'coa_code' => SystemCoaCatalog::AP,
                'debit' => $bookingBase,
                'memo' => "AP allocation {$bill->bill_number} ({$paymentNumber})",
            ];
        }

        $baseUnallocated = 0.0;
        if ($unallocatedAmount >= 0.0001) {
            $baseUnallocated = round($unallocatedAmount * $rate, 4);
            $creditMemo = $paymentType === 'SUPPLIER_DEPOSIT'
                ? ($linkedPo instanceof PurchaseOrder
                    ? "Supplier deposit {$paymentNumber} for {$linkedPo->po_number}"
                    : "Supplier deposit {$paymentNumber}")
                : "Supplier overpayment receivable {$paymentNumber}";

            $glLines[] = [
                'coa_code' => SystemCoaCatalog::SUPPLIER_OVERPAYMENT_RECEIVABLE,
                'debit' => $baseUnallocated,
                'memo' => $creditMemo,
            ];
        }

        $glLines[] = [
            'coa_id' => $account->coa_id,
            'credit' => $basePaid,
            'memo' => "Paid {$paymentNumber} from {$account->name} ({$normCurrency} {$paidAmount} @ {$rate}, {$reference})",
        ];

        $basePph = $pphWithheldAmount > 0.0001 ? round($pphWithheldAmount * $rate, 4) : 0.0;
        if ($basePph > 0.0001) {
            $category = $pphCategory ?: 'PPH_23';
            $pphCoaId = $this->withholdingResolver->payableCoaIdForMapping($pphMappingId, $tenant->id);
            $pphLine = [
                'credit' => $basePph,
                'memo' => sprintf('PPh %s withheld on %s (%s)', $category, $paymentNumber, $reference),
            ];
            if ($pphCoaId !== null) {
                $pphLine['coa_id'] = $pphCoaId;
            } else {
                $pphLine['coa_code'] = $this->withholdingResolver->payableCoaCodeForCategory($category);
            }
            $glLines[] = $pphLine;
        }

        // AP settled: positive means we paid LESS IDR than booked (Gain); negative means we paid MORE IDR than booked (Loss)
        $realizedFx = round($totalBookedApIdr + $baseUnallocated - ($basePaid + $basePph), 4);

        if ($realizedFx > 0.0001) {
            $glLines[] = [
                'coa_code' => SystemCoaCatalog::FX_GAIN,
                'credit' => $realizedFx,
                'memo' => "Realized FX gain on AP payment {$paymentNumber} ({$normCurrency})",
            ];
        } elseif ($realizedFx < -0.0001) {
            $glLines[] = [
                'coa_code' => SystemCoaCatalog::FX_LOSS,
                'debit' => abs($realizedFx),
                'memo' => "Realized FX loss on AP payment {$paymentNumber} ({$normCurrency})",
            ];
        }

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

        $journal = $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $branchId,
            actorId: $actor->id,
            sourceType: 'AP_PAYMENT',
            sourceId: $paymentId,
            description: $glDescription,
            lines: $glLines,
            postingDate: Carbon::parse($paymentDate),
            currencyCode: $normCurrency,
            exchangeRate: $rate,
        );

        return [
            'journal' => $journal,
            'realized_fx_gain_loss' => $realizedFx,
            'base_paid_amount' => $basePaid,
            'base_pph_amount' => $basePph,
        ];
    }
}
