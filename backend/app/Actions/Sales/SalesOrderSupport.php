<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Shared locking, line calculation, idempotency, and audit helpers for Sales Order actions.
 */
final class SalesOrderSupport
{
    /**
     * @var list<string>
     */
    public const API_RELATIONS = ['branch', 'customer', 'creator', 'approver', 'lines.product'];

    public function __construct(
        private readonly SalesDocumentSupportService $support,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function validIdempotencyKey(?string $idempotencyKey): ?string
    {
        return $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null;
    }

    public function findByIdempotencyKey(string $tenantId, ?string $validKey): ?SalesOrder
    {
        if ($validKey === null) {
            return null;
        }

        $existing = SalesOrder::query()
            ->where('tenant_id', $tenantId)
            ->where('idempotency_key', $validKey)
            ->first();

        return $existing instanceof SalesOrder ? $this->loadRelations($existing) : null;
    }

    /**
     * @param  list<string>  $with
     */
    public function lockOrder(string $tenantId, string $soId, array $with = []): ?SalesOrder
    {
        $query = SalesOrder::query()->where('tenant_id', $tenantId);
        if ($with !== []) {
            $query->with($with);
        }

        $locked = $query->lockForUpdate()->find($soId);

        return $locked instanceof SalesOrder ? $locked : null;
    }

    public function loadRelations(SalesOrder $so, bool $fresh = false): SalesOrder
    {
        if ($fresh) {
            /** @var SalesOrder $reloaded */
            $reloaded = $so->fresh(self::API_RELATIONS);

            return $reloaded;
        }

        return $so->load(self::API_RELATIONS);
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    public function errorResult(
        string $error,
        string $message,
        int $status = Response::HTTP_UNPROCESSABLE_ENTITY,
    ): array {
        return [
            'ok' => false,
            'status' => $status,
            'error' => $error,
            'message' => $message,
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     * @param  Collection<string, Product>  $products
     * @return array{0: float, 1: float}
     */
    public function syncLines(string $tenantId, SalesOrder $so, array $lines, Collection $products): array
    {
        $total = 0.0;
        $discountSum = 0.0;

        foreach ($lines as $row) {
            /** @var Product $product */
            $product = $products->get((string) $row['product_id']);
            $uom = $this->support->resolveUom($tenantId, $product, $row['uom_name'] ?? null);
            $qty = round((float) $row['ordered_qty'], 4);
            $price = round((float) $row['unit_price'], 4);
            $discount = round((float) ($row['discount_amount'] ?? 0), 4);
            $taxRate = (float) ($row['tax_rate'] ?? $product->tax_rate ?? 0.11);
            $calc = $this->support->calculateLineTotals($qty, $price, $discount, $taxRate);
            $total += $calc['total'];
            $discountSum += $discount;

            SalesOrderLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'sales_order_id' => $so->id,
                'product_id' => $product->id,
                'uom_name' => $uom['uom_name'],
                'conversion_to_base' => number_format($uom['conversion_to_base'], 4, '.', ''),
                'ordered_qty' => number_format($qty, 4, '.', ''),
                'delivered_qty' => '0.0000',
                'unit_price' => number_format($price, 4, '.', ''),
                'discount_amount' => number_format($discount, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($calc['total'], 4, '.', ''),
                'is_sample_data' => false,
            ]);
        }

        return [round($total, 4), round($discountSum, 4)];
    }

    /**
     * @param  array<string, mixed>  $metadata
     */
    public function logEvent(
        string $tenantId,
        string $branchId,
        string $actorId,
        string $eventType,
        SalesOrder $so,
        array $metadata,
        ?string $ipAddress = null,
    ): void {
        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            eventType: $eventType,
            targetType: 'sales_order',
            targetId: $so->id,
            auditMetadata: $metadata,
            ipAddress: $ipAddress,
        );
    }
}
