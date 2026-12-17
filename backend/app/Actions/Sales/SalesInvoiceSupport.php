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
use App\Models\SalesOrderLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Crm\B2bLoyaltyVoucherService;
use App\Services\Sales\NsfpAllocationService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Shared validation, idempotency lookup, and GL/audit issuance helpers for Sales Invoices.
 */
final class SalesInvoiceSupport
{
    private const INVOICABLE_SO_STATUSES = [
        'CONFIRMED',
        'PARTIALLY_DELIVERED',
        'DELIVERED',
        'INVOICED',
        'PARTIALLY_PAID',
    ];

    private readonly NsfpAllocationService $nsfpService;

    private readonly B2bLoyaltyVoucherService $b2bLoyalty;

    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        ?NsfpAllocationService $nsfpService = null,
        ?B2bLoyaltyVoucherService $b2bLoyalty = null,
    ) {
        $this->nsfpService = $nsfpService ?? app(NsfpAllocationService::class);
        $this->b2bLoyalty = $b2bLoyalty ?? app(B2bLoyaltyVoucherService::class);
    }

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

    public function isSalesOrderFullyInvoiced(SalesOrder $salesOrder): bool
    {
        $salesOrder->loadMissing('lines');

        $allLinesInvoiced = $salesOrder->lines->isNotEmpty() && $salesOrder->lines->every(
            static fn (SalesOrderLine $line): bool => ((float) $line->invoiced_qty + 0.0001) >= (float) $line->ordered_qty,
        );

        if ($allLinesInvoiced) {
            return true;
        }

        $totalInvoiced = (float) SalesInvoice::query()
            ->where('tenant_id', $salesOrder->tenant_id)
            ->where('sales_order_id', $salesOrder->id)
            ->where('status', '!=', 'VOIDED')
            ->sum('total_amount');

        $soTotal = (float) $salesOrder->total_amount;

        return $soTotal > 0.0 && ($totalInvoiced + 0.01) >= $soTotal;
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

            if ($salesOrder->status === 'INVOICED' && $this->isSalesOrderFullyInvoiced($salesOrder)) {
                return $this->soNotInvoicableError($salesOrder);
            }
        }

        $customerId = $salesOrder?->customer_id ?? (string) $data['customer_id'];
        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return $this->fail(Response::HTTP_NOT_FOUND, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
        }

        $doIdsToCheck = [];
        if (! empty($data['delivery_order_id'])) {
            $doIdsToCheck[] = (string) $data['delivery_order_id'];
        }
        if (is_array($data['delivery_order_ids'] ?? null)) {
            foreach ($data['delivery_order_ids'] as $doId) {
                if (is_string($doId) && trim($doId) !== '') {
                    $doIdsToCheck[] = trim($doId);
                }
            }
        }
        $doIdsToCheck = array_values(array_unique($doIdsToCheck));

        if ($doIdsToCheck !== []) {
            if (! $salesOrder instanceof SalesOrder) {
                return $this->fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_DELIVERY_ORDER',
                    'Delivery Order cannot be linked without a Sales Order.',
                );
            }

            $deliveryOrders = DeliveryOrder::query()
                ->where('tenant_id', $tenant->id)
                ->whereIn('id', $doIdsToCheck)
                ->get();

            if ($deliveryOrders->count() !== count($doIdsToCheck)) {
                return $this->fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_DELIVERY_ORDER',
                    'One or more Delivery Orders were not found.',
                );
            }

            foreach ($deliveryOrders as $deliveryOrder) {
                if (
                    $deliveryOrder->branch_id !== $branch->id
                    || $deliveryOrder->sales_order_id !== $salesOrder->id
                    || ! in_array($deliveryOrder->status, ['PARTIAL', 'DISPATCHED'], true)
                ) {
                    return $this->fail(
                        Response::HTTP_UNPROCESSABLE_ENTITY,
                        'INVALID_DELIVERY_ORDER',
                        'Delivery Order does not belong to this branch and Sales Order or has not been dispatched.',
                    );
                }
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

    /**
     * Allocates the next sequential NSFP when issuing a taxable invoice (if an active pool exists or is explicitly requested).
     *
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    public function allocateNsfpOnIssuanceIfNeeded(
        string $tenantId,
        string $branchId,
        SalesInvoice $invoice,
        float $taxTotal,
        ?bool $autoAllocateFlag = null,
        ?string $preferredAllocationId = null,
        ?string $overrideTransactionCode = null,
    ): ?array {
        if ($taxTotal <= 0.0001 || (is_string($invoice->tax_invoice_no) && trim($invoice->tax_invoice_no) !== '')) {
            return null;
        }

        if ($autoAllocateFlag === false) {
            return null;
        }

        $explicit = $autoAllocateFlag === true || ($preferredAllocationId !== null && trim($preferredAllocationId) !== '');
        if (! $explicit && ! $this->nsfpService->hasAvailablePool($tenantId, $branchId)) {
            return null;
        }

        $allocated = $this->nsfpService->allocateNext(
            tenantId: $tenantId,
            branchId: $branchId,
            preferredAllocationId: $preferredAllocationId,
            overrideTransactionCode: $overrideTransactionCode,
        );

        if ($allocated === null) {
            return $this->fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'NSFP_POOL_EXHAUSTED',
                'No active NSFP range with remaining numbers is available.',
            );
        }

        $invoice->forceFill([
            'nsfp_allocation_id' => $allocated['allocation_id'],
            'tax_invoice_no' => $allocated['tax_invoice_no'],
            'tax_invoice_date' => $invoice->tax_invoice_date ?? ($invoice->created_at?->toDateString() ?? now()->toDateString()),
            'tax_transaction_code' => $allocated['transaction_code'],
        ])->save();

        return null;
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
            $lockedSo->load('lines');
            if ($this->isSalesOrderFullyInvoiced($lockedSo) && ! in_array($lockedSo->status, ['PARTIALLY_PAID', 'PAID'], true)) {
                $lockedSo->forceFill(['status' => 'INVOICED'])->save();
            }
        }

        $currencyCode = strtoupper((string) ($invoice->currency_code ?: 'IDR'));
        $rate = $currencyCode === 'IDR' ? 1.0 : max(0.000001, (float) ($invoice->exchange_rate ?: 1.0));

        $grandTotal = round($grandTotal * $rate, 4);
        $loyaltyRedeemBase = round((float) ($invoice->loyalty_redeem_amount ?? 0) * $rate, 4);
        $subtotalBase = round($subtotal * $rate, 4);
        $taxBase = round($taxTotal * $rate, 4);

        $taxShortfall = 0.0;
        if ($grandTotal < $taxBase && $loyaltyRedeemBase > 0.0001) {
            $taxShortfall = round(min($loyaltyRedeemBase, $taxBase - $grandTotal), 4);
        }

        $revenueCredit = round(max(0.0, $grandTotal + $taxShortfall - $taxBase), 4);

        if ($grandTotal >= 0.0001 || $taxShortfall >= 0.0001) {
            $glLines = [];
            if ($grandTotal >= 0.0001) {
                $glLines[] = ['coa_code' => SystemCoaCatalog::AR, 'debit' => $grandTotal, 'memo' => "AR {$invoice->invoice_number} ({$currencyCode})"];
            }
            if ($taxShortfall >= 0.0001) {
                $glLines[] = ['coa_code' => SystemCoaCatalog::LOYALTY_POINTS_LIABILITY, 'debit' => $taxShortfall, 'memo' => "Loyalty liability applied to output tax {$invoice->invoice_number}"];
            }
            if ($revenueCredit >= 0.0001) {
                $glLines[] = ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => $revenueCredit, 'memo' => "Sales revenue {$invoice->invoice_number}"];
            }
            if ($taxBase >= 0.0001) {
                $glLines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'credit' => $taxBase, 'memo' => "VAT output {$invoice->invoice_number}"];
            }

            if (count($glLines) >= 2) {
                $debitSum = 0.0;
                $creditSum = 0.0;
                foreach ($glLines as $l) {
                    $debitSum += (float) ($l['debit'] ?? 0.0);
                    $creditSum += (float) ($l['credit'] ?? 0.0);
                }
                $residual = round(round($debitSum, 4) - round($creditSum, 4), 4);
                if ($residual !== 0.0) {
                    $lastIdx = count($glLines) - 1;
                    if (isset($glLines[$lastIdx]['credit'])) {
                        $glLines[$lastIdx]['credit'] = round((float) $glLines[$lastIdx]['credit'] + $residual, 4);
                    }
                }

                $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'SALES_INVOICE',
                    sourceId: $invoice->id,
                    description: "Sales Invoice {$invoice->invoice_number} ({$customerName})",
                    lines: $glLines,
                    currencyCode: $currencyCode,
                    exchangeRate: $rate,
                    defaultCostCenterId: $invoice->cost_center_id,
                    defaultDepartmentId: $invoice->department_id,
                    defaultProjectId: $invoice->project_id,
                );
            }
        }

        $this->b2bLoyalty->applyOnInvoiceIssuance(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            invoice: $invoice,
            grossSubtotal: max($subtotalBase, $subtotal),
            taxShortfall: $taxShortfall,
        );

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $actor->id,
            eventType: 'SALES_INVOICE_ISSUED',
            targetType: 'sales_invoice',
            targetId: $invoice->id,
            auditMetadata: [
                'invoice_number' => $invoice->invoice_number,
                'invoice_mode' => $invoice->invoice_mode ?? 'FULL',
                'total_amount' => $grandTotal,
            ],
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
                'One or more invoice line products do not belong to this tenant.',
            );
        }

        return null;
    }
}
