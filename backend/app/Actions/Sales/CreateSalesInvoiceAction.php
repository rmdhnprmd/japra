<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceLine;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Issues B2B Commercial Sales Invoices (from confirmed/delivered Sales Order or manual Accountant draft)
 * and posts balanced AR + Revenue + PPN Output GL entries (PRD 03 §6.4.1 & PRD 18 §5.1).
 */
final class CreateSalesInvoiceAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, block?: \App\Data\StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $validIdempotencyKey = $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null;
        if ($validIdempotencyKey !== null) {
            $existing = SalesInvoice::query()
                ->where('tenant_id', $tenant->id)
                ->where('idempotency_key', $validIdempotencyKey)
                ->first();
            if ($existing instanceof SalesInvoice) {
                return ['ok' => true, 'invoice' => $existing->load(['branch', 'customer', 'salesOrder', 'creator', 'verifier', 'lines'])];
            }
        }

        $salesOrder = null;
        if (! empty($data['sales_order_id'])) {
            $salesOrder = SalesOrder::query()
                ->with(['lines.product', 'customer'])
                ->where('tenant_id', $tenant->id)
                ->find($data['sales_order_id']);

            if (! $salesOrder instanceof SalesOrder) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'SO_NOT_FOUND', 'message' => 'Sales Order not found.'];
            }

            if ($salesOrder->branch_id !== $branch->id) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $salesOrder->branch_id)];
            }

            if (! in_array($salesOrder->status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED'], true)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'SO_NOT_INVOICABLE',
                    'message' => "Sales Order {$salesOrder->so_number} cannot be invoiced from status {$salesOrder->status}.",
                ];
            }
        }

        $customerId = $salesOrder?->customer_id ?? (string) $data['customer_id'];
        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'];
        }

        try {
            $result = DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $salesOrder,
                $customer,
                $data,
                $validIdempotencyKey,
                $ipAddress,
            ): array {
                if ($validIdempotencyKey !== null) {
                    $existing = SalesInvoice::query()
                        ->where('tenant_id', $tenant->id)
                        ->where('idempotency_key', $validIdempotencyKey)
                        ->first();
                    if ($existing instanceof SalesInvoice) {
                        return ['ok' => true, 'invoice' => $existing->load(['branch', 'customer', 'salesOrder', 'creator', 'verifier', 'lines'])];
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
                        return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'SO_NOT_FOUND', 'message' => 'Sales Order not found.'];
                    }

                    if (! in_array($lockedSo->status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED'], true)) {
                        return [
                            'ok' => false,
                            'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                            'error' => 'SO_NOT_INVOICABLE',
                            'message' => "Sales Order {$lockedSo->so_number} cannot be invoiced from status {$lockedSo->status}.",
                        ];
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

                [$subtotal, $taxTotal, $grandTotal] = $this->insertLines($tenant->id, $invoice, $lockedSo, $data['lines'] ?? []);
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

                    return ['ok' => true, 'invoice' => $invoice->load(['branch', 'customer', 'salesOrder', 'creator', 'verifier', 'lines'])];
                }

                $this->finalizeIssuedInvoice(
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

                return ['ok' => true, 'invoice' => $invoice->load(['branch', 'customer', 'salesOrder', 'creator', 'verifier', 'lines'])];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }

    /**
     * Issues an existing DRAFT Sales Invoice, transitioning any linked SO to INVOICED and posting AR + Revenue + VAT GL.
     *
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, block?: \App\Data\StructuredBlockPayload, error?: string, message?: string}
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
                $locked = SalesInvoice::query()
                    ->with(['customer', 'lines'])
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($invoice->id);

                if (! $locked instanceof SalesInvoice) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'INVOICE_NOT_FOUND', 'message' => 'Sales Invoice not found.'];
                }

                if ($locked->status !== 'DRAFT') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVOICE_NOT_DRAFT',
                        'message' => "Only DRAFT Sales Invoices can be issued. Current status: {$locked->status}.",
                    ];
                }

                $lockedSo = null;
                if ($locked->sales_order_id !== null) {
                    $lockedSo = SalesOrder::query()
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->find($locked->sales_order_id);

                    if (! $lockedSo instanceof SalesOrder) {
                        return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'SO_NOT_FOUND', 'message' => 'Linked Sales Order not found.'];
                    }

                    if (! in_array($lockedSo->status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED'], true)) {
                        return [
                            'ok' => false,
                            'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                            'error' => 'SO_NOT_INVOICABLE',
                            'message' => "Sales Order {$lockedSo->so_number} cannot be invoiced from status {$lockedSo->status}.",
                        ];
                    }
                }

                $subtotal = 0.0;
                $grandTotal = 0.0;
                foreach ($locked->lines as $line) {
                    $lineSub = round((float) $line->qty * (float) $line->unit_price, 4);
                    $subtotal += $lineSub;
                    $grandTotal += (float) $line->line_total;
                }
                $subtotal = round($subtotal, 4);
                $grandTotal = round($grandTotal, 4);
                $taxTotal = max(0.0, round($grandTotal - $subtotal, 4));

                $locked->forceFill([
                    'status' => 'ISSUED',
                    'total_amount' => number_format($grandTotal, 4, '.', ''),
                ])->save();

                $this->finalizeIssuedInvoice(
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

                return ['ok' => true, 'invoice' => $locked->load(['branch', 'customer', 'salesOrder', 'creator', 'verifier', 'lines'])];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }

    /**
     * Cancels (voids) a DRAFT Sales Invoice while preserving its sequential number and audit trail.
     *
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
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'INVOICE_NOT_FOUND', 'message' => 'Sales Invoice not found.'];
            }

            if ($locked->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVOICE_NOT_DRAFT',
                    'message' => "Only DRAFT Sales Invoices can be cancelled. Current status: {$locked->status}.",
                ];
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

            return ['ok' => true, 'invoice' => $locked->load(['branch', 'customer', 'salesOrder', 'creator', 'verifier', 'lines'])];
        });
    }

    private function finalizeIssuedInvoice(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        string $customerName,
        ?SalesOrder $lockedSo,
        float $subtotal,
        float $taxTotal,
        float $grandTotal,
        ?string $ipAddress,
    ): void {
        if ($lockedSo instanceof SalesOrder) {
            $lockedSo->forceFill(['status' => 'INVOICED'])->save();
        }

        if ($grandTotal >= 0.0001) {
            $glLines = [
                ['coa_code' => SystemCoaCatalog::AR, 'debit' => $grandTotal, 'memo' => "AR {$invoice->invoice_number}"],
            ];
            if ($subtotal >= 0.0001) {
                $glLines[] = ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => $subtotal, 'memo' => "Sales revenue {$invoice->invoice_number}"];
            }
            if ($taxTotal >= 0.0001) {
                $glLines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'credit' => $taxTotal, 'memo' => "VAT output {$invoice->invoice_number}"];
            }
            // Guard rounding parity if subtotal was 0
            if (count($glLines) === 2 && abs($grandTotal - $subtotal) > 0.0001 && $taxTotal < 0.0001) {
                $glLines[1]['credit'] = $grandTotal;
            }

            $this->ledger->post(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                sourceType: 'SALES_INVOICE',
                sourceId: $invoice->id,
                description: "Sales Invoice {$invoice->invoice_number} ({$customerName})",
                lines: $glLines,
            );
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $actor->id,
            eventType: 'SALES_INVOICE_ISSUED',
            targetType: 'sales_invoice',
            targetId: $invoice->id,
            auditMetadata: ['invoice_number' => $invoice->invoice_number, 'total_amount' => $grandTotal],
            ipAddress: $ipAddress,
        );
    }

    /**
     * @param  list<array<string, mixed>>  $manualLines
     * @return array{0: float, 1: float, 2: float}
     */
    private function insertLines(string $tenantId, SalesInvoice $invoice, ?SalesOrder $salesOrder, array $manualLines): array
    {
        $subtotal = 0.0;
        $taxTotal = 0.0;
        $grandTotal = 0.0;

        if ($salesOrder instanceof SalesOrder && $manualLines === []) {
            foreach ($salesOrder->lines as $soLine) {
                $qty = (float) $soLine->ordered_qty;
                $price = (float) $soLine->unit_price;
                $discount = (float) $soLine->discount_amount;
                $taxRate = (float) $soLine->tax_rate;
                $calc = $this->support->calculateLineTotals($qty, $price, $discount, $taxRate);
                $effectiveUnitPrice = $qty > 0 ? round($calc['subtotal'] / $qty, 4) : $price;

                $subtotal += $calc['subtotal'];
                $taxTotal += $calc['tax'];
                $grandTotal += $calc['total'];

                SalesInvoiceLine::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenantId,
                    'sales_invoice_id' => $invoice->id,
                    'sales_order_line_id' => $soLine->id,
                    'product_id' => $soLine->product_id,
                    'description' => $soLine->product?->name ?? 'Sales Order Item',
                    'qty' => number_format($qty, 4, '.', ''),
                    'unit_price' => number_format($effectiveUnitPrice, 4, '.', ''),
                    'tax_rate' => number_format($taxRate, 4, '.', ''),
                    'line_total' => number_format($calc['total'], 4, '.', ''),
                    'is_sample_data' => false,
                ]);
            }

            $grand = round($grandTotal, 4);
            $sub = round($subtotal, 4);

            return [$sub, round($grand - $sub, 4), $grand];
        }

        foreach ($manualLines as $row) {
            $qty = round((float) $row['qty'], 4);
            $price = round((float) $row['unit_price'], 4);
            $taxRate = (float) ($row['tax_rate'] ?? 0.11);
            $calc = $this->support->calculateLineTotals($qty, $price, 0.0, $taxRate);

            $subtotal += $calc['subtotal'];
            $taxTotal += $calc['tax'];
            $grandTotal += $calc['total'];

            SalesInvoiceLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'sales_invoice_id' => $invoice->id,
                'sales_order_line_id' => null,
                'product_id' => $row['product_id'] ?? null,
                'description' => trim((string) $row['description']),
                'qty' => number_format($qty, 4, '.', ''),
                'unit_price' => number_format($price, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($calc['total'], 4, '.', ''),
                'is_sample_data' => false,
            ]);
        }

        $grand = round($grandTotal, 4);
        $sub = round($subtotal, 4);

        return [$sub, round($grand - $sub, 4), $grand];
    }
}

