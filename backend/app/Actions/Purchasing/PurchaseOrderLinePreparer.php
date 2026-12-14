<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Product;
use App\Models\ProductUom;
use App\Models\PurchaseOrderLine;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Validates, resolves UoM conversions server-side, and persists Purchase Order lines.
 */
final class PurchaseOrderLinePreparer
{
    /**
     * Batch-loads PO line products and UoMs, deriving conversion_to_base strictly server-side.
     *
     * @param  list<array<string, mixed>>  $lines
     * @return array{ok: true, rows: list<array<string, mixed>>, total: float}|array{ok: false, status: int, error: string, message: string}
     */
    public function prepare(string $tenantId, array $lines): array
    {
        $productIds = array_values(array_unique(array_map(
            static fn (array $line): string => (string) $line['product_id'],
            $lines,
        )));

        $products = Product::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $productIds)
            ->get()
            ->keyBy('id');

        if ($products->count() !== count($productIds)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PRODUCT_NOT_FOUND',
                'message' => 'One or more Purchase Order lines reference a product that was not found.',
            ];
        }

        $uoms = ProductUom::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('product_id', $productIds)
            ->get();

        /** @var array<string, array<string, ProductUom>> $uomMap */
        $uomMap = [];
        foreach ($uoms as $uom) {
            $uomMap[(string) $uom->product_id][strtolower(trim((string) $uom->uom_name))] = $uom;
        }

        $rows = [];
        $total = 0.0;
        foreach ($lines as $line) {
            $product = $products->get((string) $line['product_id']);
            if (! $product instanceof Product) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PRODUCT_NOT_FOUND',
                    'message' => 'One or more Purchase Order lines reference a product that was not found.',
                ];
            }

            $requestedUom = isset($line['uom_name']) && trim((string) $line['uom_name']) !== ''
                ? trim((string) $line['uom_name'])
                : (string) $product->base_uom;

            if (strcasecmp($requestedUom, (string) $product->base_uom) === 0) {
                $uomName = (string) $product->base_uom;
                $conversion = 1.0;
            } else {
                $matchedUom = $uomMap[(string) $product->id][strtolower($requestedUom)] ?? null;
                if (! $matchedUom instanceof ProductUom) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_PRODUCT_UOM',
                        'message' => "Unit of measure [{$requestedUom}] is not configured for product [{$product->sku}].",
                    ];
                }

                $uomName = (string) $matchedUom->uom_name;
                $conversion = (float) $matchedUom->conversion_to_base;
            }

            $qty = round((float) $line['ordered_qty'], 4);
            $unitPrice = round((float) $line['unit_price'], 4);
            $taxRate = isset($line['tax_rate']) ? (float) $line['tax_rate'] : (float) $product->tax_rate;
            $lineSubtotal = $qty * $unitPrice;
            $lineTotal = round($lineSubtotal * (1 + $taxRate), 4);
            $total += $lineTotal;

            $rows[] = [
                'product_id' => $product->id,
                'uom_name' => $uomName,
                'conversion_to_base' => number_format($conversion, 4, '.', ''),
                'ordered_qty' => number_format($qty, 4, '.', ''),
                'received_qty' => '0.0000',
                'unit_price' => number_format($unitPrice, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($lineTotal, 4, '.', ''),
                'notes' => $line['notes'] ?? null,
                'is_sample_data' => false,
            ];
        }

        return [
            'ok' => true,
            'rows' => $rows,
            'total' => round($total, 4),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $preparedRows
     */
    public function replace(string $tenantId, string $poId, array $preparedRows): void
    {
        PurchaseOrderLine::query()
            ->where('tenant_id', $tenantId)
            ->where('purchase_order_id', $poId)
            ->delete();

        foreach ($preparedRows as $row) {
            PurchaseOrderLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'purchase_order_id' => $poId,
                ...$row,
            ]);
        }
    }
}
