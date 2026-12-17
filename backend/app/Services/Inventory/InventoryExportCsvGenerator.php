<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\Branch;
use App\Services\Inventory\Csv\InventoryAnalyticsCsvExporter;
use App\Services\Inventory\Csv\InventoryCatalogCsvExporter;
use App\Services\Inventory\Csv\InventoryWarehouseCsvExporter;
use Illuminate\Http\Response as HttpResponse;

/**
 * Facade delegating Inventory & Warehouse CSV exports to focused domain exporters.
 */
final class InventoryExportCsvGenerator
{
    public function __construct(
        private readonly InventoryCatalogCsvExporter $catalogExporter,
        private readonly InventoryWarehouseCsvExporter $warehouseExporter,
        private readonly InventoryAnalyticsCsvExporter $analyticsExporter,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $products
     */
    public function productsResponse(array $products, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->catalogExporter->productsResponse($products, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $movements
     */
    public function movementsResponse(array $movements, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->catalogExporter->movementsResponse($movements, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $orders
     */
    public function deliveryOrdersResponse(array $orders, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->catalogExporter->deliveryOrdersResponse($orders, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $transfers
     */
    public function transfersResponse(array $transfers, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->warehouseExporter->transfersResponse($transfers, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $opnames
     */
    public function opnamesResponse(array $opnames, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->warehouseExporter->opnamesResponse($opnames, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $bins
     */
    public function warehouseBinsResponse(array $bins, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->warehouseExporter->warehouseBinsResponse($bins, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $batches
     */
    public function warehouseBatchesResponse(array $batches, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->warehouseExporter->warehouseBatchesResponse($batches, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $alerts
     */
    public function warehouseExpiryAlertsResponse(array $alerts, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->warehouseExporter->warehouseExpiryAlertsResponse($alerts, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $adjustments
     */
    public function adjustmentsResponse(array $adjustments, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->analyticsExporter->adjustmentsResponse($adjustments, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $items
     */
    public function replenishmentResponse(array $items, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->analyticsExporter->replenishmentResponse($items, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $items
     */
    public function valuationResponse(array $items, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->analyticsExporter->valuationResponse($items, $branch, $suffix);
    }

    /**
     * @param  list<array<string, mixed>>  $items
     */
    public function agingResponse(array $items, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        return $this->analyticsExporter->agingResponse($items, $branch, $suffix);
    }
}
