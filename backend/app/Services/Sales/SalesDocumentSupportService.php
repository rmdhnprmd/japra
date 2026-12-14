<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\Customer;
use App\Models\Product;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\User;
use App\Services\Rbac\PermissionCatalog;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Validator;

/**
 * Shared calculations for Customer open AR exposure, UoM base conversions, and line totals.
 */
final class SalesDocumentSupportService
{
    public function __construct(
        private ?SalesDocumentProductUomResolver $productUomResolver = null,
    ) {}

    public function openArExposure(string $tenantId, string $customerId): float
    {
        return $this->openArExposureMap($tenantId, [$customerId])[$customerId] ?? 0.0;
    }

    /**
     * Batch-computes open AR exposure (unpaid invoices + open uninvoiced credit SOs)
     * in 2 aggregate SQL queries regardless of customer count.
     *
     * @param  list<string>  $customerIds
     * @return array<string, float>
     */
    public function openArExposureMap(string $tenantId, array $customerIds): array
    {
        $ids = array_values(array_unique(array_filter(
            $customerIds,
            static fn (mixed $id): bool => is_string($id) && trim($id) !== '',
        )));

        if ($ids === []) {
            return [];
        }

        $unpaidInvoices = DB::table('sales_invoices')
            ->where('tenant_id', $tenantId)
            ->whereIn('customer_id', $ids)
            ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID'])
            ->selectRaw('customer_id, COALESCE(SUM(GREATEST(0, total_amount - paid_amount - credited_amount)), 0) as open_ar')
            ->groupBy('customer_id')
            ->pluck('open_ar', 'customer_id');

        $openOrdersNotInvoiced = DB::table('sales_orders')
            ->where('tenant_id', $tenantId)
            ->whereIn('customer_id', $ids)
            ->where('payment_terms_type', 'CREDIT')
            ->whereIn('status', ['PENDING_APPROVAL', 'APPROVED', 'CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED'])
            ->selectRaw('customer_id, COALESCE(SUM(total_amount), 0) as open_orders')
            ->groupBy('customer_id')
            ->pluck('open_orders', 'customer_id');

        $map = [];
        foreach ($ids as $id) {
            $map[$id] = round(
                (float) ($unpaidInvoices[$id] ?? 0) + (float) ($openOrdersNotInvoiced[$id] ?? 0),
                4,
            );
        }

        return $map;
    }

    /**
     * Batch-prefetches tenant-scoped products referenced by document lines in a single query.
     *
     * @param  list<array<string, mixed>>  $lines
     * @return array{ok: true, products: Collection<string, Product>}|array{ok: false, status: int, error: string, message: string}
     */
    public function prefetchProductsForLines(string $tenantId, array $lines): array
    {
        return $this->uomResolver()->prefetchProductsForLines($tenantId, $lines);
    }

    /**
     * @return array{uom_name: string, conversion_to_base: float}
     */
    public function resolveUom(string $tenantId, Product $product, ?string $requestedUom): array
    {
        return $this->uomResolver()->resolveUom($tenantId, $product, $requestedUom);
    }

    private function uomResolver(): SalesDocumentProductUomResolver
    {
        return $this->productUomResolver ??= new SalesDocumentProductUomResolver;
    }

    /**
     * Validates that each line's discount_amount does not exceed qty * unit_price.
     */
    public static function validateLineDiscounts(Validator $validator, mixed $lines, string $qtyField): void
    {
        if (! is_array($lines)) {
            return;
        }

        foreach ($lines as $index => $line) {
            if (! is_array($line)) {
                continue;
            }

            $qty = isset($line[$qtyField]) && is_numeric($line[$qtyField]) ? (float) $line[$qtyField] : null;
            $unitPrice = isset($line['unit_price']) && is_numeric($line['unit_price']) ? (float) $line['unit_price'] : null;
            $discount = isset($line['discount_amount']) && is_numeric($line['discount_amount']) ? (float) $line['discount_amount'] : 0.0;

            if ($qty === null || $unitPrice === null) {
                continue;
            }

            $grossSubtotal = round($qty * $unitPrice, 4);
            if (self::exceedsGrossSubtotal($discount, $grossSubtotal)) {
                $validator->errors()->add(
                    "lines.{$index}.discount_amount",
                    'Line discount cannot exceed line subtotal (qty × unit price).'
                );
            }
        }
    }

    /**
     * @return array{subtotal: float, tax: float, total: float}
     */
    public function calculateLineTotals(float $qty, float $unitPrice, float $discountAmount, float $taxRate): array
    {
        $grossSubtotal = round($qty * $unitPrice, 4);
        if ($discountAmount < 0.0 || self::exceedsGrossSubtotal($discountAmount, $grossSubtotal)) {
            throw new \InvalidArgumentException('Line discount cannot exceed line subtotal.');
        }

        $netSubtotal = max(0.0, round($grossSubtotal - $discountAmount, 4));
        $tax = round($netSubtotal * $taxRate, 4);
        $total = round($netSubtotal + $tax, 4);

        return [
            'subtotal' => $netSubtotal,
            'tax' => $tax,
            'total' => $total,
        ];
    }

    private static function exceedsGrossSubtotal(float $discount, float $grossSubtotal): bool
    {
        return $discount > $grossSubtotal + 0.0001;
    }

    /**
     * Serializes consistent B2B customer identity fields for Sales document endpoints.
     *
     * @return array<string, mixed>
     */
    public static function serializeCustomerParty(
        ?Customer $customer,
        bool $includeCode = true,
        bool $includeContact = false,
    ): array {
        $payload = [];
        if ($includeCode) {
            $payload['customer_code'] = $customer?->code;
        }

        $payload['customer_name'] = $customer?->name;
        $payload['customer_pic_name'] = $customer?->pic_name;
        $payload['customer_location_name'] = $customer?->location_name;
        $payload['customer_avatar_data_url'] = $customer?->avatar_data_url;

        if ($includeContact) {
            $payload['customer_email'] = $customer?->contact_email;
            $payload['customer_phone'] = $customer?->phone_number;
            $payload['customer_address'] = $customer?->address;
            $payload['customer_npwp'] = $customer?->tax_id_npwp;
        }

        return $payload;
    }

    /**
     * Serializes consistent document creator identity fields for Sales document endpoints.
     *
     * @return array<string, mixed>
     */
    public static function serializeCreatorParty(
        ?string $createdById,
        ?User $creator,
        bool $includeRoleLabel = false,
    ): array {
        $payload = [
            'created_by' => $createdById,
            'created_by_name' => $creator?->full_name,
            'created_by_avatar_data_url' => $creator?->avatar_data_url,
        ];

        if ($includeRoleLabel) {
            $payload['created_by_role_label'] = PermissionCatalog::primaryShortRoleLabelForUser($creator);
        }

        return $payload;
    }

    /**
     * Recomputes parent SalesOrder payment status across all non-voided sibling invoices.
     */
    public function syncSalesOrderPaymentStatus(string $tenantId, string $salesOrderId): void
    {
        $salesOrder = SalesOrder::query()
            ->where('tenant_id', $tenantId)
            ->find($salesOrderId);

        if (! $salesOrder instanceof SalesOrder || $salesOrder->status === 'CANCELLED') {
            return;
        }

        $nonVoidedInvoices = SalesInvoice::query()
            ->where('tenant_id', $tenantId)
            ->where('sales_order_id', $salesOrderId)
            ->where('status', '!=', 'VOIDED')
            ->get(['id', 'status', 'total_amount', 'paid_amount', 'credited_amount']);

        if ($nonVoidedInvoices->isEmpty()) {
            return;
        }

        $allPaid = $nonVoidedInvoices->every(
            static fn (SalesInvoice $inv): bool => $inv->status === 'PAID',
        );
        $anySettled = $nonVoidedInvoices->contains(
            static fn (SalesInvoice $inv): bool => ((float) $inv->paid_amount + (float) $inv->credited_amount) > 0.0001,
        );

        $totalInvoiced = round((float) $nonVoidedInvoices->sum('total_amount'), 4);
        $totalSettled = round((float) $nonVoidedInvoices->sum(
            static fn (SalesInvoice $inv): float => min(
                (float) $inv->total_amount,
                (float) $inv->paid_amount + (float) $inv->credited_amount,
            ),
        ), 4);
        $soTotal = round((float) $salesOrder->total_amount, 4);

        $fullySettled = $allPaid && ($soTotal <= 0.0 || ($totalInvoiced + 0.01 >= $soTotal && $totalSettled + 0.01 >= $soTotal));
        $targetStatus = $fullySettled ? 'PAID' : ($anySettled ? 'PARTIALLY_PAID' : null);

        if ($targetStatus !== null && $salesOrder->status !== $targetStatus) {
            SalesOrder::query()
                ->where('tenant_id', $tenantId)
                ->where('id', $salesOrderId)
                ->update(['status' => $targetStatus]);
        }
    }
}
