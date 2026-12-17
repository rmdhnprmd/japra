<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\DeliveryOrder;
use App\Models\DeliveryOrderLine;
use App\Models\Product;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Crm\B2bLoyaltyVoucherService;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Sales\PriceResolutionService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles transactional Sales Invoice creation (FULL, DO_BASED, PROGRESS_TERMIN, manual) and draft cancellation.
 */
final class SalesInvoiceCreationHandler
{
    private readonly PriceResolutionService $priceResolver;

    private readonly B2bLoyaltyVoucherService $b2bLoyalty;

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SalesInvoiceSupport $invoiceSupport,
        private readonly SalesInvoiceLineCalculator $lineCalculator,
        private readonly TransactionCurrencyResolver $currencyResolver,
        ?PriceResolutionService $priceResolver = null,
        ?B2bLoyaltyVoucherService $b2bLoyalty = null,
    ) {
        $this->priceResolver = $priceResolver ?? app(PriceResolutionService::class);
        $this->b2bLoyalty = $b2bLoyalty ?? app(B2bLoyaltyVoucherService::class);
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  list<array<string, mixed>>  $manualLines
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?SalesOrder $salesOrder,
        Customer $customer,
        array $manualLines,
        ?string $validIdempotencyKey,
        ?string $ipAddress,
    ): array {
        try {
            $aborted = null;

            $result = DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $data,
                $salesOrder,
                $customer,
                $manualLines,
                $validIdempotencyKey,
                $ipAddress,
                &$aborted,
            ): ?array {
                if ($validIdempotencyKey !== null) {
                    $existing = $this->invoiceSupport->findByIdempotencyKey($tenant->id, $validIdempotencyKey);
                    if ($existing instanceof SalesInvoice) {
                        return ['ok' => true, 'invoice' => $existing->load(CreateSalesInvoiceAction::API_RELATIONS)];
                    }
                }

                $invoiceMode = $this->resolveInvoiceMode($salesOrder, $data);
                $progressPercent = isset($data['progress_percent']) && $data['progress_percent'] !== null && $data['progress_percent'] !== ''
                    ? round((float) $data['progress_percent'], 4)
                    : null;
                $progressLabel = isset($data['progress_label']) && trim((string) $data['progress_label']) !== ''
                    ? trim((string) $data['progress_label'])
                    : null;

                $lockedSo = null;
                /** @var Collection<int, SalesOrderLine> $lockedSoLines */
                $lockedSoLines = collect();
                /** @var list<array{doLine: DeliveryOrderLine, soLine: SalesOrderLine, qty: float}> $doBillPlan */
                $doBillPlan = [];
                $usedProgressPercent = 0.0;
                $existingInvoicedTotal = 0.0;
                $primaryDoId = isset($data['delivery_order_id']) && $data['delivery_order_id'] !== ''
                    ? (string) $data['delivery_order_id']
                    : null;

                if ($salesOrder instanceof SalesOrder) {
                    $lockedSo = SalesOrder::query()
                        ->with(['customer'])
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->find($salesOrder->id);

                    if (! $lockedSo instanceof SalesOrder) {
                        return $this->invoiceSupport->fail(Response::HTTP_NOT_FOUND, 'SO_NOT_FOUND', 'Sales Order not found.');
                    }

                    if (! $this->invoiceSupport->isInvoicableSalesOrderStatus($lockedSo->status)) {
                        return $this->invoiceSupport->soNotInvoicableError($lockedSo);
                    }

                    $lockedSoLines = SalesOrderLine::query()
                        ->with('product')
                        ->where('tenant_id', $tenant->id)
                        ->where('sales_order_id', $lockedSo->id)
                        ->lockForUpdate()
                        ->orderBy('id')
                        ->get();
                    $lockedSo->setRelation('lines', $lockedSoLines);

                    $siblings = SalesInvoice::query()
                        ->where('tenant_id', $tenant->id)
                        ->where('sales_order_id', $lockedSo->id)
                        ->where('status', '!=', 'VOIDED')
                        ->lockForUpdate()
                        ->get(['id', 'invoice_mode', 'progress_percent', 'total_amount']);

                    if ($lockedSo->status === 'INVOICED' && $this->invoiceSupport->isSalesOrderFullyInvoiced($lockedSo)) {
                        return $this->invoiceSupport->soNotInvoicableError($lockedSo);
                    }

                    foreach ($siblings as $sibling) {
                        $sibMode = (string) ($sibling->invoice_mode ?: 'FULL');
                        if (($invoiceMode === 'PROGRESS_TERMIN') !== ($sibMode === 'PROGRESS_TERMIN')) {
                            return $this->invoiceSupport->fail(
                                Response::HTTP_UNPROCESSABLE_ENTITY,
                                'SO_INVOICE_MODE_CONFLICT',
                                "Sales Order {$lockedSo->so_number} already uses {$sibMode} invoicing and cannot be mixed with {$invoiceMode}.",
                            );
                        }
                        if ($sibMode === 'PROGRESS_TERMIN') {
                            $usedProgressPercent += (float) ($sibling->progress_percent ?? 0.0);
                        }
                        $existingInvoicedTotal += (float) $sibling->total_amount;
                    }

                    if ($invoiceMode === 'PROGRESS_TERMIN') {
                        if ($progressPercent === null || $progressPercent <= 0.0 || $progressPercent > 100.0) {
                            return $this->invoiceSupport->fail(
                                Response::HTTP_UNPROCESSABLE_ENTITY,
                                'INVALID_PROGRESS_PERCENT',
                                'Progress percentage must be greater than 0 and at most 100.',
                            );
                        }
                        if (($usedProgressPercent + $progressPercent) > 100.0001) {
                            return $this->invoiceSupport->fail(
                                Response::HTTP_UNPROCESSABLE_ENTITY,
                                'SO_OVER_INVOICING',
                                sprintf(
                                    'Requested progress %.2f%% exceeds remaining %.2f%% on Sales Order %s.',
                                    $progressPercent,
                                    max(0.0, 100.0 - $usedProgressPercent),
                                    $lockedSo->so_number,
                                ),
                            );
                        }
                    } elseif ($invoiceMode === 'DO_BASED') {
                        $planRes = $this->buildDoBillPlan($tenant->id, $lockedSo, $lockedSoLines, $data);
                        if (! $planRes['ok']) {
                            return $planRes;
                        }
                        $doBillPlan = $planRes['plan'];
                        if ($primaryDoId === null && $planRes['primaryDoId'] !== null) {
                            $primaryDoId = $planRes['primaryDoId'];
                        }
                    } else {
                        $hasRemaining = $lockedSoLines->contains(
                            static fn (SalesOrderLine $l): bool => ((float) $l->ordered_qty - (float) $l->invoiced_qty) > 0.0001,
                        );
                        if (! $hasRemaining) {
                            return $this->invoiceSupport->fail(
                                Response::HTTP_UNPROCESSABLE_ENTITY,
                                'SO_OVER_INVOICING',
                                "Sales Order {$lockedSo->so_number} has no remaining uninvoiced quantity.",
                            );
                        }
                    }
                }

                $saveAsDraft = (bool) ($data['save_as_draft'] ?? false);
                $requestedCurrency = isset($data['currency_code']) && trim((string) $data['currency_code']) !== ''
                    ? strtoupper(trim((string) $data['currency_code']))
                    : ($lockedSo?->currency_code ?? 'IDR');
                $overrideRate = isset($data['exchange_rate'])
                    ? (float) $data['exchange_rate']
                    : ($lockedSo instanceof SalesOrder && $requestedCurrency === ($lockedSo->currency_code ?? 'IDR') && $requestedCurrency !== 'IDR'
                        ? (float) $lockedSo->exchange_rate
                        : null);

                $resolvedCurrency = $this->currencyResolver->resolve(
                    tenantId: $tenant->id,
                    currencyCode: $requestedCurrency,
                    transactionDate: now($branch->timezone ?: $tenant->default_timezone)->toDateString(),
                    overrideRate: $overrideRate,
                );
                if (! $resolvedCurrency['ok']) {
                    return $resolvedCurrency;
                }

                $invoice = SalesInvoice::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'sales_order_id' => $lockedSo?->id,
                    'delivery_order_id' => $primaryDoId,
                    'customer_id' => $customer->id,
                    'invoice_number' => $this->numberGenerator->next($tenant->id, 'sales_invoices', 'invoice_number', 'INV'),
                    'tax_invoice_no' => $data['tax_invoice_no'] ?? null,
                    'tax_transaction_code' => isset($data['tax_transaction_code']) && trim((string) $data['tax_transaction_code']) !== ''
                        ? trim((string) $data['tax_transaction_code'])
                        : '01',
                    'nsfp_allocation_id' => isset($data['nsfp_allocation_id']) && $data['nsfp_allocation_id'] !== '' ? (string) $data['nsfp_allocation_id'] : null,
                    'invoice_mode' => $invoiceMode,
                    'progress_percent' => $progressPercent !== null ? number_format($progressPercent, 4, '.', '') : null,
                    'progress_label' => $progressLabel,
                    'status' => $saveAsDraft ? 'DRAFT' : 'ISSUED',
                    'total_amount' => '0.0000',
                    'currency_code' => $resolvedCurrency['currency_code'],
                    'exchange_rate' => number_format($resolvedCurrency['exchange_rate'], 6, '.', ''),
                    'foreign_amount' => '0.0000',
                    'base_amount' => '0.0000',
                    'paid_amount' => '0.0000',
                    'credited_amount' => '0.0000',
                    'due_date' => $data['due_date'],
                    'notes' => $data['notes'] ?? null,
                    'cost_center_id' => isset($data['cost_center_id']) && $data['cost_center_id'] !== '' ? (string) $data['cost_center_id'] : null,
                    'department_id' => isset($data['department_id']) && $data['department_id'] !== '' ? (string) $data['department_id'] : null,
                    'project_id' => isset($data['project_id']) && $data['project_id'] !== '' ? (string) $data['project_id'] : null,
                    'idempotency_key' => $validIdempotencyKey,
                    'created_by' => $actor->id,
                    'is_sample_data' => false,
                ]);

                if ($lockedSo instanceof SalesOrder) {
                    [$subtotal, $taxTotal, $grandTotal] = match ($invoiceMode) {
                        'DO_BASED' => $this->lineCalculator->insertLinesFromDeliveryOrders($tenant->id, $invoice, $doBillPlan),
                        'PROGRESS_TERMIN' => $this->lineCalculator->insertLinesFromProgressTermin(
                            $tenant->id,
                            $invoice,
                            $lockedSoLines,
                            (float) $progressPercent,
                            $usedProgressPercent,
                            $progressLabel,
                        ),
                        default => $this->lineCalculator->insertLinesFromRemainingSo($tenant->id, $invoice, $lockedSo, $lockedSoLines),
                    };

                    $soTotal = round((float) $lockedSo->total_amount, 4);
                    if (($existingInvoicedTotal + $grandTotal) > ($soTotal + 0.01)) {
                        $aborted = $this->invoiceSupport->fail(
                            Response::HTTP_UNPROCESSABLE_ENTITY,
                            'SO_OVER_INVOICING',
                            "Total invoiced amount would exceed Sales Order {$lockedSo->so_number} total ({$soTotal}).",
                        );
                        throw new \RuntimeException('SO_OVER_INVOICING_ROLLBACK');
                    }
                } else {
                    $resolvedManualLines = $manualLines;
                    $productIds = array_values(array_unique(array_filter(
                        array_map(static fn (array $r): string => trim((string) ($r['product_id'] ?? '')), $manualLines),
                        static fn (string $id): bool => $id !== '',
                    )));
                    if ($productIds !== []) {
                        $products = Product::query()->where('tenant_id', $tenant->id)->whereIn('id', $productIds)->get()->keyBy('id');
                        $resolvedManualLines = $this->priceResolver->fillLineUnitPrices(
                            tenantId: $tenant->id,
                            lines: $manualLines,
                            products: $products,
                            customerId: $customer->id,
                            branchId: $branch->id,
                            currencyCode: $resolvedCurrency['currency_code'],
                            qtyField: 'qty',
                            forceResolve: (bool) ($data['auto_resolve_price'] ?? false),
                        );
                    }
                    [$subtotal, $taxTotal, $grandTotal] = $this->lineCalculator->insertManualLines(
                        $tenant->id,
                        $invoice,
                        $resolvedManualLines,
                    );
                }

                $crmEval = $this->b2bLoyalty->validateForInvoice(
                    tenant: $tenant,
                    customer: $customer,
                    subtotal: $subtotal,
                    grandTotal: $grandTotal,
                    rawVoucherCode: isset($data['voucher_code']) && is_string($data['voucher_code']) ? $data['voucher_code'] : null,
                    redeemedPoints: max(0, (int) ($data['redeemed_points'] ?? 0)),
                );
                if (! $crmEval['ok']) {
                    $aborted = $crmEval;
                    throw new \RuntimeException('SO_OVER_INVOICING_ROLLBACK');
                }

                $voucherDiscount = $crmEval['voucher_discount_amount'];
                $loyaltyRedeem = $crmEval['loyalty_redeem_amount'];
                $netGrandTotal = max(0.0, round($grandTotal - $voucherDiscount - $loyaltyRedeem, 4));
                $netSubtotal = max(0.0, round($subtotal - $voucherDiscount, 4));
                $baseGrandTotal = round($netGrandTotal * $resolvedCurrency['exchange_rate'], 4);
                $invoice->forceFill([
                    'total_amount' => number_format($netGrandTotal, 4, '.', ''),
                    'foreign_amount' => number_format($netGrandTotal, 4, '.', ''),
                    'base_amount' => number_format($baseGrandTotal, 4, '.', ''),
                    'voucher_code' => $crmEval['voucher_code'],
                    'voucher_discount_amount' => number_format($voucherDiscount, 4, '.', ''),
                    'loyalty_points_redeemed' => $crmEval['redeemed_points'],
                    'loyalty_redeem_amount' => number_format($loyaltyRedeem, 4, '.', ''),
                ])->save();

                if ($saveAsDraft) {
                    $this->auditLogger->logTenantEvent(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        eventType: 'SALES_INVOICE_DRAFT_CREATED',
                        targetType: 'sales_invoice',
                        targetId: $invoice->id,
                        auditMetadata: [
                            'invoice_number' => $invoice->invoice_number,
                            'invoice_mode' => $invoiceMode,
                            'total_amount' => $grandTotal,
                        ],
                        ipAddress: $ipAddress,
                    );

                    return ['ok' => true, 'invoice' => $invoice->load(CreateSalesInvoiceAction::API_RELATIONS)];
                }

                $nsfpErr = $this->invoiceSupport->allocateNsfpOnIssuanceIfNeeded(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    invoice: $invoice,
                    taxTotal: $taxTotal,
                    autoAllocateFlag: array_key_exists('auto_allocate_nsfp', $data) && $data['auto_allocate_nsfp'] !== null
                        ? (bool) $data['auto_allocate_nsfp']
                        : null,
                    preferredAllocationId: isset($data['nsfp_allocation_id']) && $data['nsfp_allocation_id'] !== '' ? (string) $data['nsfp_allocation_id'] : null,
                    overrideTransactionCode: isset($data['tax_transaction_code']) && $data['tax_transaction_code'] !== '' ? (string) $data['tax_transaction_code'] : null,
                );
                if ($nsfpErr !== null) {
                    $aborted = $nsfpErr;
                    throw new \RuntimeException('SO_OVER_INVOICING_ROLLBACK');
                }

                $this->invoiceSupport->finalizeIssuedInvoice(
                    tenant: $tenant,
                    branch: $branch,
                    actor: $actor,
                    invoice: $invoice,
                    customerName: $customer->name,
                    lockedSo: $lockedSo,
                    subtotal: $netSubtotal,
                    taxTotal: $taxTotal,
                    grandTotal: $netGrandTotal,
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'invoice' => $invoice->load(CreateSalesInvoiceAction::API_RELATIONS)];
            });

            return $aborted ?? $result ?? $this->invoiceSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVOICE_CREATION_FAILED', 'Unable to create Sales Invoice.');
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\RuntimeException $e) {
            if ($e->getMessage() === 'SO_OVER_INVOICING_ROLLBACK' && is_array($aborted)) {
                return $aborted;
            }
            throw $e;
        }
    }

    /**
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        ?string $ipAddress = null,
    ): array {
        return DB::transaction(function () use ($tenant, $branch, $actor, $invoice, $ipAddress): array {
            $lockedSo = null;
            if ($invoice->sales_order_id !== null) {
                $lockedSo = SalesOrder::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($invoice->sales_order_id);
            }

            $locked = SalesInvoice::query()
                ->with('lines')
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($invoice->id);

            if (! $locked instanceof SalesInvoice) {
                return $this->invoiceSupport->fail(Response::HTTP_NOT_FOUND, 'INVOICE_NOT_FOUND', 'Sales Invoice not found.');
            }

            if ($locked->status !== 'DRAFT') {
                return $this->invoiceSupport->fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVOICE_NOT_DRAFT',
                    "Only DRAFT Sales Invoices can be cancelled. Current status: {$locked->status}.",
                );
            }

            $locked->forceFill(['status' => 'VOIDED'])->save();

            if ($lockedSo instanceof SalesOrder) {
                $this->releaseReservedInvoicedQuantities($tenant->id, $locked, $lockedSo);
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SALES_INVOICE_CANCELLED',
                targetType: 'sales_invoice',
                targetId: $locked->id,
                auditMetadata: [
                    'invoice_number' => $locked->invoice_number,
                    'previous_status' => 'DRAFT',
                    'new_status' => 'VOIDED',
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'invoice' => $locked->load(CreateSalesInvoiceAction::API_RELATIONS)];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function resolveInvoiceMode(?SalesOrder $salesOrder, array $data): string
    {
        if (! $salesOrder instanceof SalesOrder) {
            return 'FULL';
        }

        $explicit = strtoupper(trim((string) ($data['invoice_mode'] ?? '')));
        if (in_array($explicit, ['FULL', 'DO_BASED', 'PROGRESS_TERMIN'], true)) {
            return $explicit;
        }

        if (! empty($data['do_lines']) || ! empty($data['delivery_order_ids']) || ! empty($data['delivery_order_id'])) {
            return 'DO_BASED';
        }

        if (isset($data['progress_percent']) && $data['progress_percent'] !== null && $data['progress_percent'] !== '') {
            return 'PROGRESS_TERMIN';
        }

        return 'FULL';
    }

    /**
     * @param  Collection<int, SalesOrderLine>  $lockedSoLines
     * @param  array<string, mixed>  $data
     * @return array{ok: true, plan: list<array{doLine: DeliveryOrderLine, soLine: SalesOrderLine, qty: float}>, primaryDoId: ?string}|array{ok: false, status: int, error: string, message: string}
     */
    private function buildDoBillPlan(
        string $tenantId,
        SalesOrder $lockedSo,
        Collection $lockedSoLines,
        array $data,
    ): array {
        $soLineMap = $lockedSoLines->keyBy('id');
        $soLinePlanned = [];
        $doLinePlanned = [];
        $plan = [];
        $primaryDoId = null;

        /** @var list<array{delivery_order_line_id: string, qty: float|int|string}> $requestedDoLines */
        $requestedDoLines = is_array($data['do_lines'] ?? null) ? $data['do_lines'] : [];

        if ($requestedDoLines !== []) {
            $doLineIds = array_values(array_unique(array_map(
                static fn (array $r): string => (string) $r['delivery_order_line_id'],
                $requestedDoLines,
            )));

            $lockedDoLines = DeliveryOrderLine::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $doLineIds)
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $doIds = $lockedDoLines->pluck('delivery_order_id')->unique()->values()->all();
            $validDos = DeliveryOrder::query()
                ->where('tenant_id', $tenantId)
                ->where('sales_order_id', $lockedSo->id)
                ->whereIn('status', ['PARTIAL', 'DISPATCHED'])
                ->whereIn('id', $doIds)
                ->pluck('id')
                ->all();
            $validDoSet = array_flip($validDos);

            foreach ($requestedDoLines as $req) {
                $doLineId = (string) $req['delivery_order_line_id'];
                $qty = round((float) $req['qty'], 4);
                /** @var ?DeliveryOrderLine $doLine */
                $doLine = $lockedDoLines->get($doLineId);

                if (! $doLine instanceof DeliveryOrderLine || ! isset($validDoSet[$doLine->delivery_order_id])) {
                    return $this->invoiceSupport->fail(
                        Response::HTTP_UNPROCESSABLE_ENTITY,
                        'INVALID_DELIVERY_ORDER',
                        'Delivery Order line does not belong to a dispatched Delivery Order for this Sales Order.',
                    );
                }

                $primaryDoId ??= $doLine->delivery_order_id;
                /** @var ?SalesOrderLine $soLine */
                $soLine = $soLineMap->get($doLine->sales_order_line_id);
                if (! $soLine instanceof SalesOrderLine) {
                    return $this->invoiceSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_DELIVERY_ORDER', 'Linked Sales Order line not found.');
                }

                $doRemaining = round((float) $doLine->dispatched_qty - (float) $doLine->invoiced_qty - ($doLinePlanned[$doLine->id] ?? 0.0), 4);
                $soRemaining = round((float) $soLine->ordered_qty - (float) $soLine->invoiced_qty - ($soLinePlanned[$soLine->id] ?? 0.0), 4);

                if ($qty <= 0.0 || $qty > ($doRemaining + 0.0001) || $qty > ($soRemaining + 0.0001)) {
                    return $this->invoiceSupport->fail(
                        Response::HTTP_UNPROCESSABLE_ENTITY,
                        'SO_OVER_INVOICING',
                        "Requested invoice qty ({$qty}) exceeds uninvoiced delivered qty ({$doRemaining}) on {$lockedSo->so_number}.",
                    );
                }

                $doLinePlanned[$doLine->id] = ($doLinePlanned[$doLine->id] ?? 0.0) + $qty;
                $soLinePlanned[$soLine->id] = ($soLinePlanned[$soLine->id] ?? 0.0) + $qty;
                $plan[] = ['doLine' => $doLine, 'soLine' => $soLine, 'qty' => $qty];
            }
        } else {
            $doIds = [];
            if (! empty($data['delivery_order_id'])) {
                $doIds[] = (string) $data['delivery_order_id'];
            }
            if (is_array($data['delivery_order_ids'] ?? null)) {
                foreach ($data['delivery_order_ids'] as $id) {
                    if (is_string($id) && trim($id) !== '') {
                        $doIds[] = trim($id);
                    }
                }
            }
            $doIds = array_values(array_unique($doIds));

            if ($doIds === []) {
                return $this->invoiceSupport->fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_DELIVERY_ORDER',
                    'DO_BASED invoicing requires delivery_order_id, delivery_order_ids, or do_lines.',
                );
            }

            $primaryDoId = $doIds[0];
            $lockedDoLines = DeliveryOrderLine::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('delivery_order_id', $doIds)
                ->lockForUpdate()
                ->orderBy('created_at')
                ->orderBy('id')
                ->get();

            foreach ($lockedDoLines as $doLine) {
                $doRemaining = round((float) $doLine->dispatched_qty - (float) $doLine->invoiced_qty, 4);
                if ($doRemaining <= 0.0001) {
                    continue;
                }

                /** @var ?SalesOrderLine $soLine */
                $soLine = $soLineMap->get($doLine->sales_order_line_id);
                if (! $soLine instanceof SalesOrderLine) {
                    continue;
                }

                $soRemaining = round((float) $soLine->ordered_qty - (float) $soLine->invoiced_qty - ($soLinePlanned[$soLine->id] ?? 0.0), 4);
                $qty = min($doRemaining, $soRemaining);
                if ($qty <= 0.0001) {
                    continue;
                }

                $soLinePlanned[$soLine->id] = ($soLinePlanned[$soLine->id] ?? 0.0) + $qty;
                $plan[] = ['doLine' => $doLine, 'soLine' => $soLine, 'qty' => $qty];
            }
        }

        if ($plan === []) {
            return $this->invoiceSupport->fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'SO_OVER_INVOICING',
                'Selected Delivery Order(s) have no remaining uninvoiced delivered quantities.',
            );
        }

        return ['ok' => true, 'plan' => $plan, 'primaryDoId' => $primaryDoId];
    }

    private function releaseReservedInvoicedQuantities(string $tenantId, SalesInvoice $voidedInvoice, SalesOrder $lockedSo): void
    {
        $soLines = SalesOrderLine::query()
            ->where('tenant_id', $tenantId)
            ->where('sales_order_id', $lockedSo->id)
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        if (($voidedInvoice->invoice_mode ?? 'FULL') === 'PROGRESS_TERMIN') {
            $remainingProgress = (float) SalesInvoice::query()
                ->where('tenant_id', $tenantId)
                ->where('sales_order_id', $lockedSo->id)
                ->where('status', '!=', 'VOIDED')
                ->where('id', '!=', $voidedInvoice->id)
                ->sum('progress_percent');

            foreach ($soLines as $soLine) {
                $restored = $remainingProgress <= 0.0001
                    ? 0.0
                    : min((float) $soLine->ordered_qty, round((float) $soLine->ordered_qty * ($remainingProgress / 100.0), 4));
                $soLine->forceFill([
                    'invoiced_qty' => number_format($restored, 4, '.', ''),
                ])->save();
            }

            return;
        }

        $doLineIds = $voidedInvoice->lines
            ->pluck('delivery_order_line_id')
            ->filter()
            ->unique()
            ->values()
            ->all();

        $doLines = $doLineIds === []
            ? collect()
            : DeliveryOrderLine::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $doLineIds)
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

        foreach ($voidedInvoice->lines as $invLine) {
            $qty = (float) $invLine->qty;

            if ($invLine->delivery_order_line_id !== null && $doLines->has($invLine->delivery_order_line_id)) {
                /** @var DeliveryOrderLine $doLine */
                $doLine = $doLines->get($invLine->delivery_order_line_id);
                $nextDoInvoiced = max(0.0, round((float) $doLine->invoiced_qty - $qty, 4));
                $doLine->forceFill(['invoiced_qty' => number_format($nextDoInvoiced, 4, '.', '')])->save();
            }

            if ($invLine->sales_order_line_id !== null && $soLines->has($invLine->sales_order_line_id)) {
                /** @var SalesOrderLine $soLine */
                $soLine = $soLines->get($invLine->sales_order_line_id);
                $nextSoInvoiced = max(0.0, round((float) $soLine->invoiced_qty - $qty, 4));
                $soLine->forceFill(['invoiced_qty' => number_format($nextSoInvoiced, 4, '.', '')])->save();
            }
        }
    }
}
