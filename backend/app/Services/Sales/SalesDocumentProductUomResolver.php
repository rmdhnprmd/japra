<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\Product;
use App\Models\ProductUom;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves tenant-scoped products and Unit-of-Measure conversions for Sales document lines.
 */
final class SalesDocumentProductUomResolver
{
    /**
     * Batch-prefetches tenant-scoped products referenced by document lines in a single query.
     *
     * @param  list<array<string, mixed>>  $lines
     * @return array{ok: true, products: Collection<string, Product>}|array{ok: false, status: int, error: string, message: string}
     */
    public function prefetchProductsForLines(string $tenantId, array $lines): array
    {
        $productIds = array_values(array_unique(array_filter(
            array_map(static fn (array $row): string => (string) ($row['product_id'] ?? ''), $lines),
            static fn (string $id): bool => trim($id) !== '',
        )));

        if ($productIds === []) {
            return $this->invalidProductResponse();
        }

        /** @var Collection<string, Product> $products */
        $products = Product::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $productIds)
            ->with(['uoms' => static fn ($query) => $query->where('tenant_id', $tenantId)])
            ->get()
            ->keyBy('id');

        if ($products->count() !== count($productIds)) {
            return $this->invalidProductResponse();
        }

        foreach ($lines as $row) {
            /** @var Product|null $product */
            $product = $products->get((string) ($row['product_id'] ?? ''));
            if (! $product instanceof Product) {
                continue;
            }

            $requestedUom = trim((string) ($row['uom_name'] ?? ''));
            if ($requestedUom === '' || $this->matchesUomName($requestedUom, (string) $product->base_uom)) {
                continue;
            }

            if (! $this->findProductUom($tenantId, $product, $requestedUom) instanceof ProductUom) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_PRODUCT_UOM',
                    'message' => sprintf('Unknown UoM "%s" for product "%s".', $requestedUom, $product->name),
                ];
            }
        }

        return ['ok' => true, 'products' => $products];
    }

    /**
     * @return array{uom_name: string, conversion_to_base: float}
     */
    public function resolveUom(string $tenantId, Product $product, ?string $requestedUom): array
    {
        $uomName = trim((string) ($requestedUom ?? $product->base_uom));
        if ($uomName === '' || $this->matchesUomName($uomName, (string) $product->base_uom)) {
            return [
                'uom_name' => $product->base_uom,
                'conversion_to_base' => 1.0,
            ];
        }

        $uom = $this->findProductUom($tenantId, $product, $uomName);

        if ($uom instanceof ProductUom) {
            return [
                'uom_name' => $uom->uom_name,
                'conversion_to_base' => (float) $uom->conversion_to_base,
            ];
        }

        throw new \InvalidArgumentException(sprintf('Unknown UoM "%s" for product "%s".', $uomName, $product->name));
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    private function invalidProductResponse(): array
    {
        return [
            'ok' => false,
            'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
            'error' => 'INVALID_PRODUCT',
            'message' => 'One or more referenced products do not exist in this workspace.',
        ];
    }

    private function findProductUom(string $tenantId, Product $product, string $uomName): ?ProductUom
    {
        if ($product->relationLoaded('uoms')) {
            return $product->uoms->first(
                fn (ProductUom $uom): bool => $uom->tenant_id === $tenantId
                    && $this->matchesUomName($uomName, (string) $uom->uom_name),
            );
        }

        return ProductUom::query()
            ->where('tenant_id', $tenantId)
            ->where('product_id', $product->id)
            ->whereRaw('LOWER(uom_name) = ?', [mb_strtolower($uomName, 'UTF-8')])
            ->first();
    }

    private function matchesUomName(string $candidate, string $target): bool
    {
        return mb_strtolower(trim($candidate), 'UTF-8') === mb_strtolower(trim($target), 'UTF-8');
    }
}
