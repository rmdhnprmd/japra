<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Product;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages B2B Sales Order drafts, credit-limit checks, committed_qty reservation, and Approval routing (PRD 22 §3.2).
 */
final class ManageSalesOrderAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly MovingAverageValuationService $valuation,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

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
        $validIdempotencyKey = $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null;
        if ($validIdempotencyKey !== null) {
            $existing = SalesOrder::query()
                ->where('tenant_id', $tenant->id)
                ->where('idempotency_key', $validIdempotencyKey)
                ->first();
            if ($existing instanceof SalesOrder) {
                return ['ok' => true, 'order' => $existing->load(['branch', 'customer', 'creator', 'approver', 'lines.product'])];
            }
        }

        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($data['customer_id']);
        if (! $customer instanceof Customer) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'];
        }

        $order = DB::transaction(function () use ($tenant, $branch, $actor, $customer, $data, $validIdempotencyKey, $ipAddress): SalesOrder {
            if ($validIdempotencyKey !== null) {
                $existing = SalesOrder::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('idempotency_key', $validIdempotencyKey)
                    ->first();
                if ($existing instanceof SalesOrder) {
                    return $existing->load(['branch', 'customer', 'creator', 'approver', 'lines.product']);
                }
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
                'notes' => $data['notes'] ?? null,
                'idempotency_key' => $validIdempotencyKey,
                'created_by' => $actor->id,
                'creator_signature' => $actor->signature_data_url,
                'creator_signed_at' => $actor->signature_data_url ? now() : null,
                'is_sample_data' => false,
            ]);

            [$total, $discountSum] = $this->syncLines($tenant->id, $so, $data['lines']);
            $so->forceFill([
                'total_amount' => number_format($total, 4, '.', ''),
                'discount_amount' => number_format($discountSum, 4, '.', ''),
                'has_special_discount' => $so->has_special_discount || $discountSum > 0.0,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SALES_ORDER_DRAFT_CREATED',
                targetType: 'sales_order',
                targetId: $so->id,
                auditMetadata: ['so_number' => $so->so_number, 'total_amount' => $total],
                ipAddress: $ipAddress,
            );

            return $so->load(['branch', 'customer', 'creator', 'approver', 'lines.product']);
        });

        return ['ok' => true, 'order' => $order];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, SalesOrder $so, array $data, ?string $ipAddress = null): array
    {
        if ($so->status !== 'DRAFT') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SO_NOT_EDITABLE',
                'message' => 'Only DRAFT Sales Orders can be modified.',
            ];
        }

        DB::transaction(function () use ($tenant, $actor, $so, $data, $ipAddress): void {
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
                $so->lines()->delete();
                [$total, $discountSum] = $this->syncLines($tenant->id, $so, $data['lines']);
                $updates['total_amount'] = number_format($total, 4, '.', '');
                $updates['discount_amount'] = number_format($discountSum, 4, '.', '');
                if ($discountSum > 0.0) {
                    $updates['has_special_discount'] = true;
                }
            }
            $updates += DigitalSignaturePolicy::creatorSignatureStampUpdates(
                actor: $actor,
                createdBy: $so->created_by,
                existingSignature: $so->creator_signature,
            );

            if ($updates !== []) {
                $so->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $so->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_ORDER_DRAFT_UPDATED',
                targetType: 'sales_order',
                targetId: $so->id,
                auditMetadata: ['so_number' => $so->so_number],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'order' => $so->fresh(['branch', 'customer', 'creator', 'approver', 'lines.product'])];
    }

    /**
     * @return array{ok: true, order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, SalesOrder $so, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $so, $ipAddress): array {
            $lockedSo = SalesOrder::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($so->id);

            if (! $lockedSo instanceof SalesOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'SO_NOT_FOUND',
                    'message' => 'Sales Order not found.',
                ];
            }

            if ($lockedSo->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'SO_NOT_CANCELLABLE',
                    'message' => 'Only DRAFT Sales Orders can be cancelled.',
                ];
            }

            $lockedSo->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedSo->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_ORDER_CANCELLED',
                targetType: 'sales_order',
                targetId: $lockedSo->id,
                auditMetadata: ['so_number' => $lockedSo->so_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'order' => $lockedSo->fresh(['branch', 'customer', 'creator', 'approver', 'lines.product'])];
        });
    }

    /**
     * Submits a DRAFT Sales Order: checks customer credit limit, reserves committed_qty, and either
     * directly confirms (un-discounted CASH) or routes through Approval Inbox (`SO`).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, order: SalesOrder, approval_item_id: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string, details?: array<string, mixed>}
     */
    public function submit(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesOrder $so,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        if ($so->status !== 'DRAFT') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SO_NOT_SUBMITTABLE',
                'message' => 'Only DRAFT Sales Orders can be submitted.',
            ];
        }

        $so->loadMissing(['customer', 'lines']);
        $customer = $so->customer;
        $orderTotal = (float) $so->total_amount;
        $escalateCreditOverride = (bool) ($data['escalate_credit_override'] ?? false);

        if ($so->payment_terms_type === 'CREDIT' && $customer instanceof Customer) {
            $openAr = $this->support->openArExposure($tenant->id, $customer->id);
            $creditLimit = (float) $customer->credit_limit;
            $projectedExposure = round($openAr + $orderTotal, 4);

            if ($projectedExposure > ($creditLimit + 0.0001) && ! $escalateCreditOverride) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'CREDIT_LIMIT_EXCEEDED',
                    'message' => sprintf(
                        'Projected AR exposure (Rp %s) exceeds customer credit limit (Rp %s).',
                        number_format($projectedExposure, 0, ',', '.'),
                        number_format($creditLimit, 0, ',', '.'),
                    ),
                    'details' => [
                        'credit_limit' => $creditLimit,
                        'open_ar' => $openAr,
                        'order_total' => $orderTotal,
                        'available_credit' => max(0.0, round($creditLimit - $openAr, 4)),
                    ],
                ];
            }
        }

        $requiresApproval = $so->payment_terms_type === 'CREDIT' || $so->has_special_discount || $escalateCreditOverride;

        try {
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $so, $requiresApproval, $orderTotal, $ipAddress): array {
                $lockedSo = SalesOrder::query()
                    ->with(['customer', 'lines'])
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($so->id);

                if (! $lockedSo instanceof SalesOrder || $lockedSo->status !== 'DRAFT') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'SO_NOT_SUBMITTABLE',
                        'message' => 'Only DRAFT Sales Orders can be submitted.',
                    ];
                }

                $this->reserveCommittedStock($tenant->id, $branch->id, $lockedSo);

                $now = now();
                $creatorUpdates = DigitalSignaturePolicy::creatorSignatureStampUpdates(
                    actor: $actor,
                    createdBy: $lockedSo->created_by,
                    existingSignature: $lockedSo->creator_signature,
                    signedAt: $now,
                );

                if (! $requiresApproval) {
                    $lockedSo->forceFill([
                        'status' => 'CONFIRMED',
                        'submitted_at' => $now,
                        'confirmed_at' => $now,
                        ...DigitalSignaturePolicy::clearedApproverAttributes(),
                        ...$creatorUpdates,
                    ])->save();

                    $this->auditLogger->logTenantEvent(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        eventType: 'SALES_ORDER_CONFIRMED',
                        targetType: 'sales_order',
                        targetId: $lockedSo->id,
                        auditMetadata: ['so_number' => $lockedSo->so_number, 'mode' => 'SELF_CONFIRM_CASH'],
                        ipAddress: $ipAddress,
                    );

                    return ['ok' => true, 'order' => $lockedSo->fresh(['branch', 'customer', 'creator', 'approver', 'lines.product']), 'approval_item_id' => null];
                }

                $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                    'subject_type' => 'SO',
                    'subject_id' => $lockedSo->id,
                    'subject_reference' => $lockedSo->so_number,
                    'subject_summary' => sprintf(
                        'Sales Order %s (%s) — %s',
                        $lockedSo->so_number,
                        $lockedSo->payment_terms_type,
                        $lockedSo->customer?->name ?? 'Customer',
                    ),
                    'amount' => $orderTotal,
                ], $ipAddress);

                if (! $approvalRes['ok']) {
                    throw new \App\Exceptions\DomainBlockException($approvalRes['block'], $approvalRes['status']);
                }

                /** @var ApprovalItem $approvalItem */
                $approvalItem = $approvalRes['item'];

                $lockedSo->forceFill([
                    'status' => 'PENDING_APPROVAL',
                    'submitted_at' => now(),
                    ...$creatorUpdates,
                ])->save();

                return [
                    'ok' => true,
                    'order' => $lockedSo->fresh(['branch', 'customer', 'creator', 'approver', 'lines.product']),
                    'approval_item_id' => $approvalItem->id,
                ];
            });
        } catch (\App\Exceptions\DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\DomainException $e) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INSUFFICIENT_AVAILABLE_STOCK',
                'message' => $e->getMessage(),
            ];
        }

        return $result;
    }

    public function releaseCommittedStock(SalesOrder $so): void
    {
        $so->loadMissing('lines');
        foreach ($so->lines as $line) {
            $remainingQty = max(0.0, (float) $line->ordered_qty - (float) $line->delivered_qty);
            $baseToRelease = round($remainingQty * (float) $line->conversion_to_base, 4);
            if ($baseToRelease <= 0.0) {
                continue;
            }

            $stock = $this->valuation->lockOrCreateStock($so->tenant_id, $so->branch_id, $line->product_id);
            $newCommitted = max(0.0, round((float) $stock->committed_qty - $baseToRelease, 4));
            $stock->forceFill(['committed_qty' => number_format($newCommitted, 4, '.', '')])->save();
        }
    }

    private function reserveCommittedStock(string $tenantId, string $branchId, SalesOrder $so): void
    {
        foreach ($so->lines as $line) {
            $baseQty = round((float) $line->ordered_qty * (float) $line->conversion_to_base, 4);
            $stock = $this->valuation->lockOrCreateStock($tenantId, $branchId, $line->product_id);
            $available = round((float) $stock->on_hand_qty - (float) $stock->committed_qty, 4);

            if ($available + 0.0001 < $baseQty) {
                throw new \DomainException(sprintf(
                    'Insufficient available stock to reserve Sales Order (available: %.4f, requested: %.4f).',
                    $available,
                    $baseQty,
                ));
            }

            $stock->forceFill([
                'committed_qty' => number_format(round((float) $stock->committed_qty + $baseQty, 4), 4, '.', ''),
            ])->save();
        }
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     * @return array{0: float, 1: float}
     */
    private function syncLines(string $tenantId, SalesOrder $so, array $lines): array
    {
        $total = 0.0;
        $discountSum = 0.0;

        foreach ($lines as $row) {
            /** @var Product $product */
            $product = Product::query()->where('tenant_id', $tenantId)->findOrFail($row['product_id']);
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
}

