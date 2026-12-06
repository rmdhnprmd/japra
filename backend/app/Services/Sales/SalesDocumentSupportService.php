<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductUom;
use App\Models\User;
use App\Services\Rbac\PermissionCatalog;
use Illuminate\Support\Facades\DB;

/**
 * Shared calculations for Customer open AR exposure, UoM base conversions, and line totals.
 */
final class SalesDocumentSupportService
{
    public function openArExposure(string $tenantId, string $customerId): float
    {
        $unpaidInvoices = (float) (DB::table('sales_invoices')
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->whereIn('status', ['ISSUED', 'PARTIALLY_PAID'])
            ->selectRaw('COALESCE(SUM(GREATEST(0, total_amount - paid_amount - credited_amount)), 0) as open_ar')
            ->value('open_ar') ?? 0);

        $openOrdersNotInvoiced = (float) (DB::table('sales_orders')
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->where('payment_terms_type', 'CREDIT')
            ->whereIn('status', ['PENDING_APPROVAL', 'APPROVED', 'CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED'])
            ->sum('total_amount') ?? 0);

        return round($unpaidInvoices + $openOrdersNotInvoiced, 4);
    }

    /**
     * @return array{uom_name: string, conversion_to_base: float}
     */
    public function resolveUom(string $tenantId, Product $product, ?string $requestedUom): array
    {
        $uomName = trim((string) ($requestedUom ?? $product->base_uom));
        if ($uomName === '' || strcasecmp($uomName, $product->base_uom) === 0) {
            return [
                'uom_name' => $product->base_uom,
                'conversion_to_base' => 1.0,
            ];
        }

        $uom = ProductUom::query()
            ->where('tenant_id', $tenantId)
            ->where('product_id', $product->id)
            ->whereRaw('LOWER(uom_name) = ?', [strtolower($uomName)])
            ->first();

        if ($uom instanceof ProductUom) {
            return [
                'uom_name' => $uom->uom_name,
                'conversion_to_base' => (float) $uom->conversion_to_base,
            ];
        }

        return [
            'uom_name' => $product->base_uom,
            'conversion_to_base' => 1.0,
        ];
    }

    /**
     * @return array{subtotal: float, tax: float, total: float}
     */
    public function calculateLineTotals(float $qty, float $unitPrice, float $discountAmount, float $taxRate): array
    {
        $netSubtotal = max(0.0, round(($qty * $unitPrice) - $discountAmount, 4));
        $tax = round($netSubtotal * $taxRate, 4);
        $total = round($netSubtotal + $tax, 4);

        return [
            'subtotal' => $netSubtotal,
            'tax' => $tax,
            'total' => $total,
        ];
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
}
