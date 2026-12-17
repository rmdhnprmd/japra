<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\Customer;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles locking, validation, and atomic one-click conversion of a Sales Quotation into a Sales Order.
 */
final class SalesQuotationConversionHandler
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, quotation: SalesQuotation, sales_order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function convertToSalesOrder(
        Tenant $tenant,
        User $actor,
        SalesQuotation $sq,
        string $paymentTermsType = 'CASH',
        ?string $ipAddress = null,
    ): array {
        if (! in_array($paymentTermsType, ['CASH', 'CREDIT'], true)) {
            return SalesQuotationSupport::fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'INVALID_PAYMENT_TERMS_TYPE',
                'Payment terms type must be CASH or CREDIT.',
            );
        }

        $preCheckError = $this->conversionBlockError($sq);
        if ($preCheckError !== null) {
            return $preCheckError;
        }

        return DB::transaction(function () use ($tenant, $actor, $sq, $paymentTermsType, $ipAddress): array {
            $lockedSq = SalesQuotation::query()
                ->with(['branch', 'lines'])
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($sq->id);

            if (! $lockedSq instanceof SalesQuotation) {
                return SalesQuotationSupport::fail(Response::HTTP_NOT_FOUND, 'QUOTATION_NOT_FOUND', 'Sales quotation not found.');
            }

            $lockedError = $this->conversionBlockError($lockedSq);
            if ($lockedError !== null) {
                return $lockedError;
            }

            if (
                $lockedSq->valid_until !== null
                && $lockedSq->valid_until->toDateString() < SalesQuotationSupport::resolveBusinessToday($tenant, $lockedSq->branch)
            ) {
                return SalesQuotationSupport::fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'QUOTATION_EXPIRED',
                    'Expired quotations past their valid_until date cannot be converted to a Sales Order.',
                );
            }

            $activeCustomer = Customer::query()
                ->where('tenant_id', $tenant->id)
                ->find($lockedSq->customer_id);
            if (! $activeCustomer instanceof Customer) {
                return SalesQuotationSupport::fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'CUSTOMER_DELETED',
                    'Cannot convert quotation because the customer has been deleted or is inactive.',
                );
            }

            $so = $this->createSalesOrderFromQuotation($tenant, $actor, $lockedSq, $paymentTermsType);

            $lockedSq->forceFill([
                'status' => 'ACCEPTED',
                'converted_sales_order_id' => $so->id,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedSq->branch_id,
                actorId: $actor->id,
                eventType: 'QUOTATION_CONVERTED_TO_SO',
                targetType: 'sales_order',
                targetId: $so->id,
                auditMetadata: ['quotation_number' => $lockedSq->quotation_number, 'so_number' => $so->so_number],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'quotation' => $lockedSq->fresh(['branch', 'customer', 'creator', 'lines.product']),
                'sales_order' => $so->load(['branch', 'customer', 'creator', 'lines.product']),
            ];
        });
    }

    /**
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    private function conversionBlockError(SalesQuotation $sq): ?array
    {
        if ($sq->status === 'CANCELLED') {
            return SalesQuotationSupport::fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'QUOTATION_CANCELLED', 'Cancelled quotations cannot be modified.');
        }

        if ($sq->converted_sales_order_id !== null) {
            return SalesQuotationSupport::fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'QUOTATION_ALREADY_CONVERTED',
                'This quotation has already been converted into a Sales Order.',
            );
        }

        if (in_array($sq->status, ['REJECTED', 'EXPIRED'], true)) {
            return SalesQuotationSupport::fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'QUOTATION_NOT_CONVERTIBLE',
                "Quotation in status {$sq->status} cannot be converted to a Sales Order.",
            );
        }

        return null;
    }

    private function createSalesOrderFromQuotation(
        Tenant $tenant,
        User $actor,
        SalesQuotation $lockedSq,
        string $paymentTermsType,
    ): SalesOrder {
        $discountSum = 0.0;
        foreach ($lockedSq->lines as $line) {
            $discountSum += (float) $line->discount_amount;
        }

        $so = SalesOrder::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $lockedSq->branch_id,
            'customer_id' => $lockedSq->customer_id,
            'sales_quotation_id' => $lockedSq->id,
            'so_number' => $this->numberGenerator->next($tenant->id, 'sales_orders', 'so_number', 'SO'),
            'status' => 'DRAFT',
            'payment_terms_type' => $paymentTermsType,
            'discount_amount' => number_format($discountSum, 4, '.', ''),
            'has_special_discount' => $discountSum > 0.0,
            'total_amount' => $lockedSq->total_amount,
            'currency_code' => $lockedSq->currency_code ?? 'IDR',
            'exchange_rate' => $lockedSq->exchange_rate ?? '1.000000',
            'foreign_amount' => $lockedSq->foreign_amount ?? $lockedSq->total_amount,
            'base_amount' => $lockedSq->base_amount ?? $lockedSq->total_amount,
            'notes' => $lockedSq->notes,
            'created_by' => $actor->id,
            'creator_signature' => $actor->signature_data_url,
            'creator_signed_at' => $actor->signature_data_url ? now() : null,
            'is_sample_data' => false,
        ]);

        foreach ($lockedSq->lines as $line) {
            SalesOrderLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'sales_order_id' => $so->id,
                'product_id' => $line->product_id,
                'uom_name' => $line->uom_name,
                'conversion_to_base' => $line->conversion_to_base,
                'ordered_qty' => $line->qty,
                'delivered_qty' => '0.0000',
                'unit_price' => $line->unit_price,
                'discount_amount' => $line->discount_amount,
                'tax_rate' => $line->tax_rate,
                'line_total' => $line->line_total,
                'is_sample_data' => false,
            ]);
        }

        return $so;
    }
}
