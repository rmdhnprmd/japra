<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\DeliveryOrder;
use App\Models\Product;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Shared validation, idempotency lookup, and GL/audit issuance helpers for Sales Invoices.
 */
final class SalesInvoiceSupport
{
    private const INVOICABLE_SO_STATUSES = ['CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED'];

    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function validIdempotencyKey(?string $idempotencyKey): ?string
    {
        return $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null;
    }

    public function findByIdempotencyKey(string $tenantId, string $idempotencyKey): ?SalesInvoice
    {
        return SalesInvoice::query()
            ->where('tenant_id', $tenantId)
            ->where('idempotency_key', $idempotencyKey)
            ->first();
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    public function fail(int $status, string $error, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $error, 'message' => $message];
    }

    public function isInvoicableSalesOrderStatus(string $status): bool
    {
        return in_array($status, self::INVOICABLE_SO_STATUSES, true);
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    public function soNotInvoicableError(SalesOrder $salesOrder): array
    {
        return $this->fail(
            Response::HTTP_UNPROCESSABLE_ENTITY,
            'SO_NOT_INVOICABLE',
            "Sales Order {$salesOrder->so_number} cannot be invoiced from status {$salesOrder->status}.",
        );
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, salesOrder: ?SalesOrder, customer: Customer, manualLines: list<array<string, mixed>>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function resolveCreationContext(Tenant $tenant, Branch $branch, array $data): array
    {
        $salesOrder = null;
        if (! empty($data['sales_order_id'])) {
            $salesOrder = SalesOrder::query()
                ->with(['lines.product', 'customer'])
                ->where('tenant_id', $tenant->id)
                ->find($data['sales_order_id']);

            if (! $salesOrder instanceof SalesOrder) {
                return $this->fail(Response::HTTP_NOT_FOUND, 'SO_NOT_FOUND', 'Sales Order not found.');
            }

            if ($salesOrder->branch_id !== $branch->id) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->sodEngine->branchContextMismatch($branch->id, $salesOrder->branch_id),
                ];
            }

            if (! $this->isInvoicableSalesOrderStatus($salesOrder->status)) {
                return $this->soNotInvoicableError($salesOrder);
            }
        }

        $customerId = $salesOrder?->customer_id ?? (string) $data['customer_id'];
        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return $this->fail(Response::HTTP_NOT_FOUND, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
        }

        if (! empty($data['delivery_order_id'])) {
            $deliveryOrder = DeliveryOrder::query()
                ->where('tenant_id', $tenant->id)
                ->find((string) $data['delivery_order_id']);

            if (
                ! $deliveryOrder instanceof DeliveryOrder
                || $deliveryOrder->branch_id !== $branch->id
                || ! $salesOrder instanceof SalesOrder
                || $deliveryOrder->sales_order_id !== $salesOrder->id
            ) {
                return $this->fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_DELIVERY_ORDER',
                    'Delivery Order does not belong to this branch and Sales Order.',
                );
            }
        }

        /** @var list<array<string, mixed>> $manualLines */
        $manualLines = is_array($data['lines'] ?? null) ? $data['lines'] : [];
        if ($salesOrder instanceof SalesOrder && $manualLines !== []) {
            return $this->fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'SO_MANUAL_LINES_NOT_ALLOWED',
                'Manual invoice lines cannot be provided when invoicing from a Sales Order.',
            );
        }

        $productError = $this->validateManualProductIds($tenant->id, $manualLines);
        if ($productError !== null) {
            return $productError;
        }

        return [
            'ok' => true,
            'salesOrder' => $salesOrder,
            'customer' => $customer,
            'manualLines' => $manualLines,
        ];
    }

    public function finalizeIssuedInvoice(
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

        $grandTotal = round($grandTotal, 4);
        $subtotal = min(round($subtotal, 4), $grandTotal);
        $taxTotal = round($grandTotal - $subtotal, 4);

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

            $creditSum = 0.0;
            for ($i = 1, $count = count($glLines); $i < $count; $i++) {
                $creditSum += (float) ($glLines[$i]['credit'] ?? 0.0);
            }
            $residual = round($grandTotal - round($creditSum, 4), 4);
            if ($residual !== 0.0 && count($glLines) > 1) {
                $lastIdx = count($glLines) - 1;
                $glLines[$lastIdx]['credit'] = round((float) ($glLines[$lastIdx]['credit'] ?? 0.0) + $residual, 4);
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
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    private function validateManualProductIds(string $tenantId, array $manualLines): ?array
    {
        if ($manualLines === []) {
            return null;
        }

        $productIds = array_values(array_unique(array_filter(
            array_map(static fn (array $row): ?string => isset($row['product_id']) && $row['product_id'] !== '' ? (string) $row['product_id'] : null, $manualLines),
            static fn (?string $id): bool => $id !== null,
        )));

        if ($productIds === []) {
            return null;
        }

        $validCount = Product::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $productIds)
            ->count();

        if ($validCount !== count($productIds)) {
            return $this->fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'INVALID_PRODUCT',
                'One or more referenced products do not exist in this workspace.',
            );
        }

        return null;
    }
}
