<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\Branch;
use App\Models\PurchaseOrder;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;

/**
 * Resolves supplier open AP bills, active purchase orders, and supplier credit
 * balance context for AP Payment & Supplier Deposit creation forms.
 */
final class ApPaymentContextService
{
    public function __construct(
        private readonly SupplierCreditPoolService $creditPool,
    ) {}

    /** @return array<string, mixed> */
    public function buildContext(Tenant $tenant, Branch $branch, Supplier $supplier): array
    {
        $openBills = SupplierBill::query()
            ->with('purchaseOrder:id,po_number')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('supplier_id', $supplier->id)
            ->whereIn('status', ['APPROVED', 'PARTIALLY_PAID'])
            ->orderByRaw('due_date ASC NULLS LAST')
            ->orderBy('created_at')
            ->get()
            ->filter(static fn (SupplierBill $bill): bool => $bill->openBalance() > 0.0001)
            ->values();

        $activeOrders = PurchaseOrder::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('supplier_id', $supplier->id)
            ->whereIn('status', ['APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED'])
            ->orderByDesc('created_at')
            ->limit(50)
            ->get(['id', 'po_number', 'status', 'total_amount', 'created_at']);

        $creditStats = $this->creditPool->creditBalanceForSupplier($tenant->id, $supplier->id, $branch->id);

        return [
            'branch_id' => $branch->id,
            'supplier_id' => $supplier->id,
            'supplier_has_npwp' => trim((string) ($supplier->npwp ?? $supplier->tax_id ?? '')) !== '',
            'available_credit_balance' => (float) $creditStats['available_credit'],
            'open_bills' => $openBills->map(static fn (SupplierBill $bill): array => [
                'id' => $bill->id,
                'bill_number' => $bill->bill_number,
                'po_number' => $bill->purchaseOrder?->po_number,
                'status' => $bill->status,
                'branch_id' => $bill->branch_id,
                'currency_code' => $bill->currency_code ?? 'IDR',
                'exchange_rate' => (float) ($bill->exchange_rate ?? 1.0),
                'subtotal_amount' => (float) $bill->subtotal_amount,
                'total_amount' => (float) $bill->total_amount,
                'pph_withheld_amount' => (float) ($bill->pph_withheld_amount ?? 0.0),
                'net_payable_amount' => $bill->netPayableAmount(),
                'paid_amount' => (float) $bill->paid_amount,
                'debited_amount' => (float) $bill->debited_amount,
                'remaining_balance' => $bill->openBalance(),
                'due_date' => $bill->due_date?->toDateString(),
                'created_by' => $bill->created_by,
            ])->all(),
            'active_purchase_orders' => $activeOrders->map(static fn (PurchaseOrder $po): array => [
                'id' => $po->id,
                'po_number' => $po->po_number,
                'status' => $po->status,
                'total_amount' => (float) $po->total_amount,
                'created_at' => $po->created_at?->toIso8601String(),
            ])->all(),
        ];
    }
}
