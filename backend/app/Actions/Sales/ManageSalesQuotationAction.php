<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\SalesQuotation;
use App\Models\SalesQuotationLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages B2B Sales Quotations and one-click conversion into Sales Orders (PRD 03 §6.4.1 & PRD 22 §3.2).
 */
final class ManageSalesQuotationAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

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
        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($data['customer_id']);
        if (! $customer instanceof Customer) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'];
        }

        $quotation = DB::transaction(function () use ($tenant, $branch, $actor, $customer, $data, $ipAddress): SalesQuotation {
            $sq = SalesQuotation::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'customer_id' => $customer->id,
                'quotation_number' => $this->numberGenerator->next($tenant->id, 'sales_quotations', 'quotation_number', 'QUO'),
                'status' => 'DRAFT',
                'valid_until' => $data['valid_until'],
                'total_amount' => '0.0000',
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            $total = $this->syncLines($tenant->id, $sq, $data['lines']);
            $sq->forceFill(['total_amount' => number_format($total, 4, '.', '')])->save();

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
        if ($sq->converted_sales_order_id !== null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_ALREADY_CONVERTED',
                'message' => 'Converted quotations cannot be modified.',
            ];
        }

        if (($data['status'] ?? null) === 'REJECTED' && trim((string) ($data['rejection_reason'] ?? '')) === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'REJECTION_REASON_REQUIRED',
                'message' => 'A rejection reason is required when marking a quotation REJECTED.',
            ];
        }

        DB::transaction(function () use ($tenant, $actor, $sq, $data, $ipAddress): void {
            $updates = [];
            foreach (['status', 'valid_until', 'notes', 'rejection_reason'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $data[$field];
                }
            }
            if (($data['status'] ?? null) === 'SENT' && $sq->sent_at === null) {
                $updates['sent_at'] = now();
            }

            if ($sq->status === 'DRAFT' && isset($data['lines']) && is_array($data['lines'])) {
                $sq->lines()->delete();
                $updates['total_amount'] = number_format($this->syncLines($tenant->id, $sq, $data['lines']), 4, '.', '');
            }

            if ($updates !== []) {
                $sq->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $sq->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_UPDATED',
                targetType: 'sales_quotation',
                targetId: $sq->id,
                auditMetadata: ['quotation_number' => $sq->quotation_number, 'status' => $sq->status],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'quotation' => $sq->fresh(['branch', 'customer', 'creator', 'lines.product'])];
    }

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
        if ($sq->converted_sales_order_id !== null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_ALREADY_CONVERTED',
                'message' => 'This quotation has already been converted into a Sales Order.',
            ];
        }

        if (in_array($sq->status, ['REJECTED', 'EXPIRED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'QUOTATION_NOT_CONVERTIBLE',
                'message' => "Quotation in status {$sq->status} cannot be converted to a Sales Order.",
            ];
        }

        $sq->loadMissing('lines');

        $so = DB::transaction(function () use ($tenant, $actor, $sq, $paymentTermsType, $ipAddress): SalesOrder {
            $discountSum = 0.0;
            foreach ($sq->lines as $line) {
                $discountSum += (float) $line->discount_amount;
            }

            $so = SalesOrder::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $sq->branch_id,
                'customer_id' => $sq->customer_id,
                'sales_quotation_id' => $sq->id,
                'so_number' => $this->numberGenerator->next($tenant->id, 'sales_orders', 'so_number', 'SO'),
                'status' => 'DRAFT',
                'payment_terms_type' => $paymentTermsType,
                'discount_amount' => number_format($discountSum, 4, '.', ''),
                'has_special_discount' => $discountSum > 0.0,
                'total_amount' => $sq->total_amount,
                'notes' => $sq->notes,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            foreach ($sq->lines as $line) {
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

            $sq->forceFill([
                'status' => 'ACCEPTED',
                'converted_sales_order_id' => $so->id,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $sq->branch_id,
                actorId: $actor->id,
                eventType: 'QUOTATION_CONVERTED_TO_SO',
                targetType: 'sales_order',
                targetId: $so->id,
                auditMetadata: ['quotation_number' => $sq->quotation_number, 'so_number' => $so->so_number],
                ipAddress: $ipAddress,
            );

            return $so->load(['branch', 'customer', 'creator', 'lines.product']);
        });

        return [
            'ok' => true,
            'quotation' => $sq->fresh(['branch', 'customer', 'creator', 'lines.product']),
            'sales_order' => $so,
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     */
    private function syncLines(string $tenantId, SalesQuotation $sq, array $lines): float
    {
        $total = 0.0;
        foreach ($lines as $row) {
            /** @var Product $product */
            $product = Product::query()->where('tenant_id', $tenantId)->findOrFail($row['product_id']);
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

