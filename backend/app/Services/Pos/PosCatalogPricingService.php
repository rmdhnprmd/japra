<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\BranchProductStock;
use App\Models\Product;
use App\Models\ProductUom;
use Symfony\Component\Uid\Uuid;

/**
 * Resolves POS product/UoM mappings, authoritative branch catalog prices, tax rates, and order totals.
 */
final class PosCatalogPricingService
{
    /**
     * Resolves product & UoM conversion for a POS line item.
     *
     * @return array{ok: true, product: Product, uom_name: string, conversion: float}|array{ok: false, error_code: string, reason: string}
     */
    public function resolveProductAndUom(string $tenantId, array $line): array
    {
        $productId = isset($line['product_id']) ? (string) $line['product_id'] : '';
        $sku = isset($line['sku']) ? trim((string) $line['sku']) : '';
        $barcode = isset($line['barcode']) ? trim((string) $line['barcode']) : '';

        $product = null;
        if ($productId !== '' && Uuid::isValid($productId)) {
            $product = Product::query()->where('tenant_id', $tenantId)->with('uoms')->find($productId);
        }
        if (! $product instanceof Product && $sku !== '') {
            $product = Product::query()->where('tenant_id', $tenantId)->where('sku', $sku)->with('uoms')->first();
        }
        if (! $product instanceof Product && $barcode !== '') {
            $product = Product::query()->where('tenant_id', $tenantId)->where('barcode', $barcode)->with('uoms')->first();
        }

        if (! $product instanceof Product) {
            return [
                'ok' => false,
                'error_code' => 'MASTER_PRODUCT_NOT_FOUND',
                'reason' => sprintf('SKU/Product [%s] no longer exists in master catalog.', $sku ?: ($barcode ?: $productId)),
            ];
        }

        $requestedUom = trim((string) ($line['uom_name'] ?? $product->base_uom));
        if (strcasecmp($requestedUom, $product->base_uom) === 0 || $requestedUom === '') {
            return ['ok' => true, 'product' => $product, 'uom_name' => $product->base_uom, 'conversion' => 1.0];
        }

        $uom = $product->uoms->first(
            static fn (ProductUom $u): bool => strcasecmp($u->uom_name, $requestedUom) === 0,
        );

        if (! $uom instanceof ProductUom) {
            return [
                'ok' => false,
                'error_code' => 'MASTER_UOM_NOT_FOUND',
                'reason' => sprintf('UoM [%s] is not mapped for product %s.', $requestedUom, $product->sku),
            ];
        }

        return [
            'ok' => true,
            'product' => $product,
            'uom_name' => $uom->uom_name,
            'conversion' => (float) $uom->conversion_to_base,
        ];
    }

    /**
     * Resolves authoritative branch catalog unit price for a product and UoM.
     */
    public function resolveCatalogUnitPrice(Branch $branch, Product $product, string $uomName, float $conversion): float
    {
        $branchOverride = BranchProductStock::query()
            ->where('tenant_id', $branch->tenant_id)
            ->where('branch_id', $branch->id)
            ->where('product_id', $product->id)
            ->value('branch_sell_price_override');

        $baseSellPrice = $branchOverride !== null
            ? (float) $branchOverride
            : (float) $product->default_sell_price;

        if (strcasecmp($uomName, $product->base_uom) !== 0) {
            $uomRow = $product->uoms->first(
                static fn (ProductUom $u): bool => strcasecmp($u->uom_name, $uomName) === 0,
            );
            if ($uomRow !== null && $uomRow->sell_price_override !== null) {
                return round((float) $uomRow->sell_price_override, 4);
            }
            if ($conversion > 0.0 && abs($conversion - 1.0) > 0.0001) {
                return round($baseSellPrice * $conversion, 4);
            }
        }

        return round($baseSellPrice, 4);
    }

    /**
     * Resolves authoritative tax rate (decimal 0..1) from product and branch tax scheme.
     */
    public function resolveEffectiveTaxRate(Branch $branch, Product $product): float
    {
        $branchTaxRate = match ($branch->tax_scheme) {
            'PB1' => 0.10,
            'PPN' => 0.11,
            default => 0.0,
        };
        if ($branch->tax_scheme === 'NONE') {
            return 0.0;
        }

        $rawRate = (float) $product->tax_rate;
        $normalized = $rawRate > 1.0 ? round($rawRate / 100.0, 4) : $rawRate;

        return $normalized > 0.0 ? $normalized : $branchTaxRate;
    }

    /**
     * Computes authoritative subtotal, discounts, service charge, tax, and grand total matching `@japra/shared`.
     *
     * @param  list<array{qty: float, unit_price: float, tax_rate: float, discount_amount: float}>  $lines
     * @return array{subtotal_amount: float, line_discount_total: float, cart_discount_total: float, discount_amount: float, service_charge_amount: float, tax_amount: float, total_amount: float}
     */
    public function computeOrderTotals(Branch $branch, array $lines, float $cartDiscountAmount = 0.0): array
    {
        $grossSubtotal = 0.0;
        $lineDiscountTotal = 0.0;
        $weightedTax = 0.0;

        foreach ($lines as $line) {
            $lineGross = round((float) $line['qty'] * (float) $line['unit_price']);
            $lineDisc = min($lineGross, max(0.0, round((float) ($line['discount_amount'] ?? 0))));
            $lineNet = max(0.0, $lineGross - $lineDisc);
            $rawRate = (float) ($line['tax_rate'] ?? 0.0);
            $rate = $rawRate > 1.0 ? $rawRate / 100.0 : max(0.0, $rawRate);

            $grossSubtotal += $lineGross;
            $lineDiscountTotal += $lineDisc;
            $weightedTax += $lineNet * $rate;
        }

        $afterLineDisc = max(0.0, $grossSubtotal - $lineDiscountTotal);
        $cartDiscountTotal = min($afterLineDisc, max(0.0, round($cartDiscountAmount)));
        $netBaseAmount = max(0.0, $afterLineDisc - $cartDiscountTotal);

        $branchTaxRate = match ($branch->tax_scheme) {
            'PB1' => 0.10,
            'PPN' => 0.11,
            default => 0.0,
        };
        $effectiveTaxRate = $afterLineDisc > 0.0 ? ($weightedTax / $afterLineDisc) : $branchTaxRate;
        $serviceRate = max(0.0, (float) ($branch->service_charge_rate ?? 0.0));

        if ($branch->is_tax_inclusive) {
            $divisor = (1.0 + $serviceRate) * (1.0 + $effectiveTaxRate);
            $netBase = $divisor > 0.0 ? ($netBaseAmount / $divisor) : $netBaseAmount;
            $serviceChargeAmount = round($netBase * $serviceRate);
            $taxAmount = max(0.0, $netBaseAmount - round($netBase) - $serviceChargeAmount);
            $totalAmount = $netBaseAmount;
        } else {
            $serviceChargeAmount = round($netBaseAmount * $serviceRate);
            $taxAmount = round(($netBaseAmount + $serviceChargeAmount) * $effectiveTaxRate);
            $totalAmount = $netBaseAmount + $serviceChargeAmount + $taxAmount;
        }

        return [
            'subtotal_amount' => round($grossSubtotal, 4),
            'line_discount_total' => round($lineDiscountTotal, 4),
            'cart_discount_total' => round($cartDiscountTotal, 4),
            'discount_amount' => round($lineDiscountTotal + $cartDiscountTotal, 4),
            'service_charge_amount' => round($serviceChargeAmount, 4),
            'tax_amount' => round($taxAmount, 4),
            'total_amount' => round($totalAmount, 4),
        ];
    }
}
