<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;

/**
 * Resolves customer open AR invoices, active sales orders, and overpayment credit
 * balance context for Customer Receipt & Deposit creation forms.
 */
final class CustomerReceiptContextService
{
    public function __construct(
        private readonly CustomerCreditPoolService $creditPool,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function buildContext(Tenant $tenant, Branch $branch, Customer $customer): array
    {
        $openInvoices = SalesInvoice::query()
            ->with('salesOrder:id,so_number')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('customer_id', $customer->id)
            ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID'])
            ->orderByRaw('due_date ASC NULLS LAST')
            ->orderBy('created_at')
            ->get()
            ->filter(static fn (SalesInvoice $inv): bool => round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 4) > 0.0001)
            ->values();

        $activeOrders = SalesOrder::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('customer_id', $customer->id)
            ->whereIn('status', ['CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'INVOICED', 'PARTIALLY_PAID'])
            ->orderByDesc('created_at')
            ->limit(50)
            ->get(['id', 'so_number', 'status', 'total_amount', 'payment_terms_type', 'created_at']);

        $creditStats = $this->creditPool->creditBalanceForCustomer($tenant->id, $customer->id, $branch->id);

        return [
            'branch_id' => $branch->id,
            'customer_id' => $customer->id,
            'available_credit_balance' => (float) $creditStats['available_credit'],
            'open_invoices' => $openInvoices->map(static fn (SalesInvoice $inv): array => [
                'id' => $inv->id,
                'invoice_number' => $inv->invoice_number,
                'so_number' => $inv->salesOrder?->so_number,
                'status' => $inv->status,
                'branch_id' => $inv->branch_id,
                'total_amount' => (float) $inv->total_amount,
                'paid_amount' => (float) $inv->paid_amount,
                'credited_amount' => (float) $inv->credited_amount,
                'remaining_balance' => max(
                    0.0,
                    round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 4),
                ),
                'due_date' => $inv->due_date?->toDateString(),
                'created_by' => $inv->created_by,
            ])->all(),
            'active_sales_orders' => $activeOrders->map(static fn (SalesOrder $so): array => [
                'id' => $so->id,
                'so_number' => $so->so_number,
                'status' => $so->status,
                'payment_terms_type' => $so->payment_terms_type,
                'total_amount' => (float) $so->total_amount,
                'created_at' => $so->created_at?->toIso8601String(),
            ])->all(),
        ];
    }
}
