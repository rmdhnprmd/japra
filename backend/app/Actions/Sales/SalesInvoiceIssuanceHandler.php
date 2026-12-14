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

                    $existingIssuedInvoice = SalesInvoice::query()
                        ->where('tenant_id', $tenant->id)
                        ->where('sales_order_id', $lockedSo->id)
                        ->where('id', '!=', $locked->id)
                        ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID', 'PAID'])
                        ->exists();

                    if ($existingIssuedInvoice) {
                        return $this->invoiceSupport->fail(
                            Response::HTTP_UNPROCESSABLE_ENTITY,
                            'SO_INVOICE_ALREADY_EXISTS',
                            "Sales Order {$lockedSo->so_number} has already been invoiced.",
                        );
                    }
                } else {
                    $lockedSo = null;
                }

                [$subtotal, $taxTotal, $grandTotal] = $this->lineCalculator->summarizePersistedLines($locked->lines);

                $locked->forceFill([
                    'status' => 'ISSUED',
                    'total_amount' => number_format($grandTotal, 4, '.', ''),
                ])->save();

                $this->invoiceSupport->finalizeIssuedInvoice(
                    tenant: $tenant,
                    branch: $branch,
                    actor: $actor,
                    invoice: $locked,
                    customerName: $locked->customer?->name ?? 'Customer',
                    lockedSo: $lockedSo,
                    subtotal: $subtotal,
                    taxTotal: $taxTotal,
                    grandTotal: $grandTotal,
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'invoice' => $locked->load(CreateSalesInvoiceAction::API_RELATIONS)];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }
}
