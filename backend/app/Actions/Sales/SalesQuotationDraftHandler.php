<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Product;
use App\Models\SalesQuotation;
use App\Models\SalesQuotationLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Sales\PriceResolutionService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Sales Quotation creation, draft/status updates, cancellation, and line item calculations.
 */
final class SalesQuotationDraftHandler
{
    private readonly PriceResolutionService $priceResolver;

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly TransactionCurrencyResolver $currencyResolver,
        ?PriceResolutionService $priceResolver = null,
    ) {
        $this->priceResolver = $priceResolver ?? app(PriceResolutionService::class);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, quotation: SalesQuotation}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if (SalesQuotationSupport::isValidUntilInPast($data['valid_until'], $tenant, $branch)) {
            return SalesQuotationSupport::fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'QUOTATION_VALID_UNTIL_IN_PAST',
                'Quotation validity date cannot be earlier than the current business date.',
            );
        }

        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($data['customer_id']);
        if (! $customer instanceof Customer) {
            return SalesQuotationSupport::fail(Response::HTTP_NOT_FOUND, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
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
            qtyField: 'qty',
            forceResolve: (bool) ($data['auto_resolve_price'] ?? false),
        );

        $quotation = DB::transaction(function () use ($tenant, $branch, $actor, $customer, $data, $resolvedLines, $products, $resolvedCurrency, $ipAddress): SalesQuotation {
            $sq = SalesQuotation::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'customer_id' => $customer->id,
                'quotation_number' => $this->numberGenerator->next($tenant->id, 'sales_quotations', 'quotation_number', 'QUO'),
                'status' => 'DRAFT',
                'valid_until' => $data['valid_until'],
                'total_amount' => '0.0000',
                'currency_code' => $resolvedCurrency['currency_code'],
                'exchange_rate' => number_format($resolvedCurrency['exchange_rate'], 6, '.', ''),
                'foreign_amount' => '0.0000',
                'base_amount' => '0.0000',
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
                'creator_signature' => $actor->signature_data_url,
                'creator_signed_at' => $actor->signature_data_url ? now() : null,
            ]);

            $total = $this->syncLines($tenant->id, $sq, $resolvedLines, $products);
            $baseAmount = round($total * $resolvedCurrency['exchange_rate'], 4);
            $sq->forceFill([
                'total_amount' => number_format($total, 4, '.', ''),
                'foreign_amount' => number_format($total, 4, '.', ''),
                'base_amount' => number_format($baseAmount, 4, '.', ''),
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_CREATED',
                targetType: 'sales_quotation',
                targetId: $sq->id,
                auditMetadata: ['quotation_number' => $sq->quotation_number, 'total_amount' => $total],
                ipAddress: $ipAddress,
            );

            return $sq->load(['branch', 'customer', 'creator', 'lines.product']);
        });

        return ['ok' => true, 'quotation' => $quotation];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, quotation: SalesQuotation}|array{ok: false, status: int, error: string, message: string}
     */
    public function update(Tenant $tenant, User $actor, SalesQuotation $sq, array $data, ?string $ipAddress = null): array
    {
        if (($data['status'] ?? null) === 'REJECTED' && trim((string) ($data['rejection_reason'] ?? '')) === '') {
            return SalesQuotationSupport::fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'REJECTION_REASON_REQUIRED',
                'A rejection reason is required when marking a quotation REJECTED.',
            );
        }

        return DB::transaction(function () use ($tenant, $actor, $sq, $data, $ipAddress): array {
            $lockedSq = SalesQuotation::query()
                ->with('branch')
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($sq->id);

            $guardFailure = SalesQuotationSupport::guardUpdatableQuotation($lockedSq, $data, $tenant);
            if ($guardFailure !== null) {
                return $guardFailure;
            }
            /** @var SalesQuotation $lockedSq */
            $updatesResult = $this->buildAndSyncUpdates($lockedSq, $tenant, $actor, $data);
            if (! $updatesResult['ok']) {
                return $updatesResult;
            }

            if ($updatesResult['updates'] !== []) {
                $lockedSq->forceFill($updatesResult['updates'])->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedSq->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_UPDATED',
                targetType: 'sales_quotation',
                targetId: $lockedSq->id,
                auditMetadata: ['quotation_number' => $lockedSq->quotation_number, 'status' => $lockedSq->status],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'quotation' => $lockedSq->fresh(['branch', 'customer', 'creator', 'lines.product'])];
        });
    }

    /**
     * @return array{ok: true, quotation: SalesQuotation}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, SalesQuotation $sq, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $sq, $ipAddress): array {
            $lockedSq = SalesQuotation::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($sq->id);

            if (! $lockedSq instanceof SalesQuotation) {
                return SalesQuotationSupport::fail(Response::HTTP_NOT_FOUND, 'QUOTATION_NOT_FOUND', 'Sales Quotation not found.');
            }

            if ($lockedSq->status !== 'DRAFT') {
                return SalesQuotationSupport::fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'QUOTATION_NOT_CANCELLABLE',
                    'Only DRAFT Sales Quotations can be cancelled.',
                );
            }

            $lockedSq->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedSq->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_CANCELLED',
                targetType: 'sales_quotation',
                targetId: $lockedSq->id,
                auditMetadata: ['quotation_number' => $lockedSq->quotation_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'quotation' => $lockedSq->fresh(['branch', 'customer', 'creator', 'lines.product'])];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, updates: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    private function buildAndSyncUpdates(SalesQuotation $lockedSq, Tenant $tenant, User $actor, array $data): array
    {
        $updates = [];
        foreach (['status', 'valid_until', 'notes', 'rejection_reason'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field];
            }
        }
        if (($data['status'] ?? null) === 'SENT' && $lockedSq->sent_at === null) {
            $updates['sent_at'] = now();
        }
        $updates += DigitalSignaturePolicy::creatorSignatureStampUpdates(
            actor: $actor,
            createdBy: $lockedSq->created_by,
            existingSignature: $lockedSq->creator_signature,
            allowOverwrite: $lockedSq->status === 'DRAFT',
        );

        if ($lockedSq->status === 'DRAFT' && isset($data['lines']) && is_array($data['lines'])) {
            $prefetched = $this->support->prefetchProductsForLines($tenant->id, $data['lines']);
            if (! $prefetched['ok']) {
                return $prefetched;
            }

            $resolvedLines = $this->priceResolver->fillLineUnitPrices(
                tenantId: $tenant->id,
                lines: $data['lines'],
                products: $prefetched['products'],
                customerId: $lockedSq->customer_id,
                branchId: $lockedSq->branch_id,
                currencyCode: (string) ($data['currency_code'] ?? $lockedSq->currency_code ?? 'IDR'),
                qtyField: 'qty',
                forceResolve: (bool) ($data['auto_resolve_price'] ?? false),
            );

            $lockedSq->lines()->delete();
            $updates['total_amount'] = number_format($this->syncLines($tenant->id, $lockedSq, $resolvedLines, $prefetched['products']), 4, '.', '');
        }

        return ['ok' => true, 'updates' => $updates];
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     * @param  Collection<string, Product>  $products
     */
    private function syncLines(string $tenantId, SalesQuotation $sq, array $lines, Collection $products): float
    {
        $total = 0.0;
        foreach ($lines as $row) {
            /** @var Product $product */
            $product = $products->get((string) $row['product_id']);
            $uom = $this->support->resolveUom($tenantId, $product, $row['uom_name'] ?? null);
            $qty = round((float) $row['qty'], 4);
            $price = round((float) $row['unit_price'], 4);
            $discount = round((float) ($row['discount_amount'] ?? 0), 4);
            $taxRate = (float) ($row['tax_rate'] ?? $product->tax_rate ?? 0.11);
            $calc = $this->support->calculateLineTotals($qty, $price, $discount, $taxRate);
            $total += $calc['total'];

            SalesQuotationLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'sales_quotation_id' => $sq->id,
                'product_id' => $product->id,
                'uom_name' => $uom['uom_name'],
                'conversion_to_base' => number_format($uom['conversion_to_base'], 4, '.', ''),
                'qty' => number_format($qty, 4, '.', ''),
                'unit_price' => number_format($price, 4, '.', ''),
                'discount_amount' => number_format($discount, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($calc['total'], 4, '.', ''),
            ]);
        }

        return round($total, 4);
    }
}
