<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles transactional Sales Invoice creation (draft or immediate issue) and draft cancellation.
 */
final class SalesInvoiceCreationHandler
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SalesInvoiceSupport $invoiceSupport,
        private readonly SalesInvoiceLineCalculator $lineCalculator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @param  list<array<string, mixed>>  $manualLines
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?SalesOrder $salesOrder,
        Customer $customer,
        array $manualLines,
        ?string $validIdempotencyKey,
        ?string $ipAddress,
    ): array {
        try {
            return DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $data,
                $salesOrder,
                $customer,
                $manualLines,
                $validIdempotencyKey,
                $ipAddress,
            ): array {
                if ($validIdempotencyKey !== null) {
                    $existing = $this->invoiceSupport->findByIdempotencyKey($tenant->id, $validIdempotencyKey);
                    if ($existing instanceof SalesInvoice) {
                        return ['ok' => true, 'invoice' => $existing->load(CreateSalesInvoiceAction::API_RELATIONS)];
                    }
                }

                $lockedSo = null;
                if ($salesOrder instanceof SalesOrder) {
                    $lockedSo = SalesOrder::query()
                        ->with(['lines.product', 'customer'])
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->find($salesOrder->id);

                    if (! $lockedSo instanceof SalesOrder) {
                        return $this->invoiceSupport->fail(Response::HTTP_NOT_FOUND, 'SO_NOT_FOUND', 'Sales Order not found.');
                    }

                    if (! $this->invoiceSupport->isInvoicableSalesOrderStatus($lockedSo->status)) {
                        return $this->invoiceSupport->soNotInvoicableError($lockedSo);
                    }

                    $existingActiveInvoice = SalesInvoice::query()
                        ->where('tenant_id', $tenant->id)
                        ->where('sales_order_id', $lockedSo->id)
                        ->where('status', '!=', 'VOIDED')
                        ->lockForUpdate()
                        ->first();

                    if ($existingActiveInvoice instanceof SalesInvoice) {
                        return $this->invoiceSupport->fail(
                            Response::HTTP_UNPROCESSABLE_ENTITY,
                            'SO_INVOICE_ALREADY_EXISTS',
                            "Sales Order {$lockedSo->so_number} already has an active invoice ({$existingActiveInvoice->invoice_number}, status: {$existingActiveInvoice->status}).",
                        );
                    }
                }

                $saveAsDraft = (bool) ($data['save_as_draft'] ?? false);

                $invoice = SalesInvoice::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'sales_order_id' => $lockedSo?->id,
                    'delivery_order_id' => $data['delivery_order_id'] ?? null,
                    'customer_id' => $customer->id,
                    'invoice_number' => $this->numberGenerator->next($tenant->id, 'sales_invoices', 'invoice_number', 'INV'),
                    'tax_invoice_no' => $data['tax_invoice_no'] ?? null,
                    'status' => $saveAsDraft ? 'DRAFT' : 'ISSUED',
                    'total_amount' => '0.0000',
                    'paid_amount' => '0.0000',
                    'credited_amount' => '0.0000',
                    'due_date' => $data['due_date'],
                    'notes' => $data['notes'] ?? null,
                    'idempotency_key' => $validIdempotencyKey,
                    'created_by' => $actor->id,
                    'is_sample_data' => false,
                ]);

                [$subtotal, $taxTotal, $grandTotal] = $this->lineCalculator->insertLines(
                    $tenant->id,
                    $invoice,
                    $lockedSo,
                    $manualLines,
                );
                $invoice->forceFill(['total_amount' => number_format($grandTotal, 4, '.', '')])->save();

                if ($saveAsDraft) {
                    $this->auditLogger->logTenantEvent(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        eventType: 'SALES_INVOICE_DRAFT_CREATED',
                        targetType: 'sales_invoice',
                        targetId: $invoice->id,
                        auditMetadata: ['invoice_number' => $invoice->invoice_number, 'total_amount' => $grandTotal],
                        ipAddress: $ipAddress,
                    );

                    return ['ok' => true, 'invoice' => $invoice->load(CreateSalesInvoiceAction::API_RELATIONS)];
                }

                $this->invoiceSupport->finalizeIssuedInvoice(
                    tenant: $tenant,
                    branch: $branch,
                    actor: $actor,
                    invoice: $invoice,
                    customerName: $customer->name,
                    lockedSo: $lockedSo,
                    subtotal: $subtotal,
                    taxTotal: $taxTotal,
                    grandTotal: $grandTotal,
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'invoice' => $invoice->load(CreateSalesInvoiceAction::API_RELATIONS)];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }

    /**
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        ?string $ipAddress = null,
    ): array {
        return DB::transaction(function () use ($tenant, $branch, $actor, $invoice, $ipAddress): array {
            $locked = SalesInvoice::query()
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
                    "Only DRAFT Sales Invoices can be cancelled. Current status: {$locked->status}.",
                );
            }

            $locked->forceFill(['status' => 'VOIDED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SALES_INVOICE_CANCELLED',
                targetType: 'sales_invoice',
                targetId: $locked->id,
                auditMetadata: [
                    'invoice_number' => $locked->invoice_number,
                    'previous_status' => 'DRAFT',
                    'new_status' => 'VOIDED',
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'invoice' => $locked->load(CreateSalesInvoiceAction::API_RELATIONS)];
        });
    }
}
