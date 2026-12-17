<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Sales\PriceResolutionService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles B2B Sales Order draft creation, draft modification, and draft cancellation.
 */
final class SalesOrderDraftHandler
{
    private readonly PriceResolutionService $priceResolver;

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly SalesOrderSupport $orderSupport,
        private readonly TransactionCurrencyResolver $currencyResolver,
        ?PriceResolutionService $priceResolver = null,
    ) {
        $this->priceResolver = $priceResolver ?? app(PriceResolutionService::class);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $validIdempotencyKey = $this->orderSupport->validIdempotencyKey($idempotencyKey);
        $existing = $this->orderSupport->findByIdempotencyKey($tenant->id, $validIdempotencyKey);
        if ($existing instanceof SalesOrder) {
            return ['ok' => true, 'order' => $existing];
        }

        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($data['customer_id']);
        if (! $customer instanceof Customer) {
            return $this->orderSupport->errorResult('CUSTOMER_NOT_FOUND', 'Customer not found.', Response::HTTP_NOT_FOUND);
        }

        $prefetched = $this->support->prefetchProductsForLines($tenant->id, $data['lines']);
        if (! $prefetched['ok']) {
            return $prefetched;
        }
        $products = $prefetched['products'];

        $resolvedCurrency = $this->currencyResolver->resolve(
            tenantId: $tenant->id,
            currencyCode: isset($data['currency_code']) ? (string) $data['currency_code'] : 'IDR',
            transactionDate: now($branch->timezone ?: $tenant->default_timezone)->toDateString(),
            overrideRate: isset($data['exchange_rate']) ? (float) $data['exchange_rate'] : null,
        );
        if (! $resolvedCurrency['ok']) {
            return $resolvedCurrency;
        }

        $resolvedLines = $this->priceResolver->fillLineUnitPrices(
            tenantId: $tenant->id,
            lines: $data['lines'],
            products: $products,
            customerId: $customer->id,
            branchId: $branch->id,
            currencyCode: $resolvedCurrency['currency_code'],
            qtyField: 'ordered_qty',
            forceResolve: (bool) ($data['auto_resolve_price'] ?? false),
        );

        $order = DB::transaction(function () use ($tenant, $branch, $actor, $customer, $data, $resolvedLines, $products, $resolvedCurrency, $validIdempotencyKey, $ipAddress): SalesOrder {
            $existing = $this->orderSupport->findByIdempotencyKey($tenant->id, $validIdempotencyKey);
            if ($existing instanceof SalesOrder) {
                return $existing;
            }

            $so = SalesOrder::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'customer_id' => $customer->id,
                'so_number' => $this->numberGenerator->next($tenant->id, 'sales_orders', 'so_number', 'SO'),
                'status' => 'DRAFT',
                'payment_terms_type' => strtoupper((string) ($data['payment_terms_type'] ?? 'CASH')),
                'discount_amount' => '0.0000',
                'has_special_discount' => (bool) ($data['has_special_discount'] ?? false),
                'total_amount' => '0.0000',
                'currency_code' => $resolvedCurrency['currency_code'],
                'exchange_rate' => number_format($resolvedCurrency['exchange_rate'], 6, '.', ''),
                'foreign_amount' => '0.0000',
                'base_amount' => '0.0000',
                'notes' => $data['notes'] ?? null,
                'idempotency_key' => $validIdempotencyKey,
                'created_by' => $actor->id,
                'creator_signature' => $actor->signature_data_url,
                'creator_signed_at' => $actor->signature_data_url ? now() : null,
                'is_sample_data' => false,
            ]);

            [$total, $discountSum] = $this->orderSupport->syncLines($tenant->id, $so, $resolvedLines, $products);
            $baseAmount = round($total * $resolvedCurrency['exchange_rate'], 4);
            $so->forceFill([
                'total_amount' => number_format($total, 4, '.', ''),
                'foreign_amount' => number_format($total, 4, '.', ''),
                'base_amount' => number_format($baseAmount, 4, '.', ''),
                'discount_amount' => number_format($discountSum, 4, '.', ''),
                'has_special_discount' => $so->has_special_discount || $discountSum > 0.0,
            ])->save();

            $this->orderSupport->logEvent(
                $tenant->id,
                $branch->id,
                $actor->id,
                'SALES_ORDER_DRAFT_CREATED',
                $so,
                ['so_number' => $so->so_number, 'total_amount' => $total],
                $ipAddress,
            );

            return $this->orderSupport->loadRelations($so);
        });

        return ['ok' => true, 'order' => $order];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, SalesOrder $so, array $data, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $so, $data, $ipAddress): array {
            $lockedSo = $this->orderSupport->lockOrder($tenant->id, $so->id);
            if (! $lockedSo instanceof SalesOrder) {
                return $this->orderSupport->errorResult('SO_NOT_FOUND', 'Sales Order not found.', Response::HTTP_NOT_FOUND);
            }

            if ($lockedSo->status !== 'DRAFT') {
                return $this->orderSupport->errorResult('SO_NOT_EDITABLE', 'Only DRAFT Sales Orders can be modified.');
            }

            $updates = [];
            if (array_key_exists('payment_terms_type', $data)) {
                $updates['payment_terms_type'] = strtoupper((string) $data['payment_terms_type']);
            }
            if (array_key_exists('has_special_discount', $data)) {
                $updates['has_special_discount'] = (bool) $data['has_special_discount'];
            }
            if (array_key_exists('notes', $data)) {
                $updates['notes'] = $data['notes'];
            }

            if (isset($data['lines']) && is_array($data['lines'])) {
                $prefetched = $this->support->prefetchProductsForLines($tenant->id, $data['lines']);
                if (! $prefetched['ok']) {
                    return $prefetched;
                }

                $resolvedLines = $this->priceResolver->fillLineUnitPrices(
                    tenantId: $tenant->id,
                    lines: $data['lines'],
                    products: $prefetched['products'],
                    customerId: $lockedSo->customer_id,
                    branchId: $lockedSo->branch_id,
                    currencyCode: (string) ($data['currency_code'] ?? $lockedSo->currency_code ?? 'IDR'),
                    qtyField: 'ordered_qty',
                    forceResolve: (bool) ($data['auto_resolve_price'] ?? false),
                );

                $lockedSo->lines()->delete();
                [$total, $discountSum] = $this->orderSupport->syncLines($tenant->id, $lockedSo, $resolvedLines, $prefetched['products']);
                $updates['total_amount'] = number_format($total, 4, '.', '');
                $updates['discount_amount'] = number_format($discountSum, 4, '.', '');
                if ($discountSum > 0.0) {
                    $updates['has_special_discount'] = true;
                }
            }

            $updates += DigitalSignaturePolicy::creatorSignatureStampUpdates(
                actor: $actor,
                createdBy: $lockedSo->created_by,
                existingSignature: $lockedSo->creator_signature,
            );

            if ($updates !== []) {
                $lockedSo->forceFill($updates)->save();
            }

            $this->orderSupport->logEvent(
                $tenant->id,
                $lockedSo->branch_id,
                $actor->id,
                'SALES_ORDER_DRAFT_UPDATED',
                $lockedSo,
                ['so_number' => $lockedSo->so_number],
                $ipAddress,
            );

            return ['ok' => true, 'order' => $this->orderSupport->loadRelations($lockedSo, true)];
        });
    }

    /**
     * @return array{ok: true, order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, SalesOrder $so, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $so, $ipAddress): array {
            $lockedSo = $this->orderSupport->lockOrder($tenant->id, $so->id);
            if (! $lockedSo instanceof SalesOrder) {
                return $this->orderSupport->errorResult('SO_NOT_FOUND', 'Sales Order not found.', Response::HTTP_NOT_FOUND);
            }

            if ($lockedSo->status !== 'DRAFT') {
                return $this->orderSupport->errorResult('SO_NOT_CANCELLABLE', 'Only DRAFT Sales Orders can be cancelled.');
            }

            $lockedSo->forceFill(['status' => 'CANCELLED'])->save();

            $this->orderSupport->logEvent(
                $tenant->id,
                $lockedSo->branch_id,
                $actor->id,
                'SALES_ORDER_CANCELLED',
                $lockedSo,
                ['so_number' => $lockedSo->so_number],
                $ipAddress,
            );

            return ['ok' => true, 'order' => $this->orderSupport->loadRelations($lockedSo, true)];
        });
    }
}
