<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Issues existing DRAFT Sales Invoices under canonical SalesOrder-first lock ordering.
 */
final class SalesInvoiceIssuanceHandler
{
    public function __construct(
        private readonly SalesInvoiceSupport $invoiceSupport,
        private readonly SalesInvoiceLineCalculator $lineCalculator,
    ) {}

    /**
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function issue(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        ?string $ipAddress = null,
    ): array {
        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $invoice, $ipAddress): array {
                // Canonical lock order: SalesOrder before SalesInvoice to avoid deadlocks with invoice creation.
                $lockedSo = null;
                if ($invoice->sales_order_id !== null) {
                    $lockedSo = SalesOrder::query()
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->find($invoice->sales_order_id);
                }

                $locked = SalesInvoice::query()
                    ->with(['customer', 'lines'])
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($invoice->id);

                if (! $locked instanceof SalesInvoice) {
                    return $this->invoiceSupport->fail(Response::HTTP_NOT_FOUND, 'INVOICE_NOT_FOUND', 'Sales Invoice not found.');
                }

                if ($locked->status !== 'DRAFT') {
                    return $this->invoiceSupport->fail(
                        Response::HTTP_UNPROCESSABLE_ENTITY,
                        'INVOICE_NOT_DRAFT',
                        "Only DRAFT Sales Invoices can be issued. Current status: {$locked->status}.",
                    );
                }

                [$subtotal, $taxTotal, $grandTotal] = $this->lineCalculator->summarizePersistedLines($locked->lines);
                $voucherDiscount = round((float) ($locked->voucher_discount_amount ?? 0), 4);
                $loyaltyRedeem = round((float) ($locked->loyalty_redeem_amount ?? 0), 4);
                $netGrandTotal = max(0.0, round($grandTotal - $voucherDiscount - $loyaltyRedeem, 4));
                $netSubtotal = max(0.0, round($subtotal - $voucherDiscount, 4));

                if ($locked->sales_order_id !== null) {
                    if (! $lockedSo instanceof SalesOrder || $lockedSo->id !== $locked->sales_order_id) {
                        $lockedSo = SalesOrder::query()
                            ->where('tenant_id', $tenant->id)
                            ->lockForUpdate()
                            ->find($locked->sales_order_id);
                    }

                    if (! $lockedSo instanceof SalesOrder) {
                        return $this->invoiceSupport->fail(Response::HTTP_NOT_FOUND, 'SO_NOT_FOUND', 'Linked Sales Order not found.');
                    }

                    if (! $this->invoiceSupport->isInvoicableSalesOrderStatus($lockedSo->status)) {
                        return $this->invoiceSupport->soNotInvoicableError($lockedSo);
                    }

                    $otherInvoicedTotal = (float) SalesInvoice::query()
                        ->where('tenant_id', $tenant->id)
                        ->where('sales_order_id', $lockedSo->id)
                        ->where('id', '!=', $locked->id)
                        ->where('status', '!=', 'VOIDED')
                        ->sum('total_amount');

                    $soTotal = round((float) $lockedSo->total_amount, 4);
                    if (($otherInvoicedTotal + $grandTotal) > ($soTotal + 0.01)) {
                        return $this->invoiceSupport->fail(
                            Response::HTTP_UNPROCESSABLE_ENTITY,
                            'SO_OVER_INVOICING',
                            "Issuing invoice {$locked->invoice_number} would exceed Sales Order {$lockedSo->so_number} total.",
                        );
                    }
                } else {
                    $lockedSo = null;
                }

                $nsfpErr = $this->invoiceSupport->allocateNsfpOnIssuanceIfNeeded(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    invoice: $locked,
                    taxTotal: $taxTotal,
                    preferredAllocationId: $locked->nsfp_allocation_id,
                    overrideTransactionCode: $locked->tax_transaction_code,
                );
                if ($nsfpErr !== null) {
                    return $nsfpErr;
                }

                $rate = strtoupper((string) ($locked->currency_code ?: 'IDR')) === 'IDR'
                    ? 1.0
                    : max(0.000001, (float) ($locked->exchange_rate ?: 1.0));
                $baseGrandTotal = round($netGrandTotal * $rate, 4);

                $locked->forceFill([
                    'status' => 'ISSUED',
                    'total_amount' => number_format($netGrandTotal, 4, '.', ''),
                    'foreign_amount' => number_format($netGrandTotal, 4, '.', ''),
                    'base_amount' => number_format($baseGrandTotal, 4, '.', ''),
                ])->save();

                $this->invoiceSupport->finalizeIssuedInvoice(
                    tenant: $tenant,
                    branch: $branch,
                    actor: $actor,
                    invoice: $locked,
                    customerName: $locked->customer?->name ?? 'Customer',
                    lockedSo: $lockedSo,
                    subtotal: $netSubtotal,
                    taxTotal: $taxTotal,
                    grandTotal: $netGrandTotal,
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'invoice' => $locked->load(CreateSalesInvoiceAction::API_RELATIONS)];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }
}
