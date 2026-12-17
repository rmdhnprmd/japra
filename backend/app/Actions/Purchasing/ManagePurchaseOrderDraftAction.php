<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Branch;
use App\Models\Project;
use App\Models\PurchaseOrder;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Purchase Order draft creation and editing.
 */
final class ManagePurchaseOrderDraftAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly PurchaseOrderLinePreparer $linePreparer,
        private readonly TransactionCurrencyResolver $currencyResolver,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $idempotencyKey, $ipAddress): array {
            $supplier = Supplier::query()
                ->where('tenant_id', $tenant->id)
                ->find($data['supplier_id']);

            if (! $supplier instanceof Supplier) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'SUPPLIER_NOT_FOUND',
                    'message' => 'Selected supplier was not found or has been deleted.',
                ];
            }

            $projectId = isset($data['project_id']) && trim((string) $data['project_id']) !== ''
                ? trim((string) $data['project_id'])
                : null;
            if ($projectId !== null && ! Project::query()->where('tenant_id', $tenant->id)->where('id', $projectId)->exists()) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_PROJECT',
                    'message' => 'Selected project was not found in this tenant.',
                ];
            }

            $preparedLines = $this->linePreparer->prepare($tenant->id, $data['lines']);
            if (! $preparedLines['ok']) {
                return $preparedLines;
            }

            $resolvedCurrency = $this->currencyResolver->resolve(
                tenantId: $tenant->id,
                currencyCode: isset($data['currency_code']) ? (string) $data['currency_code'] : 'IDR',
                transactionDate: now($branch->timezone ?: $tenant->default_timezone)->toDateString(),
                overrideRate: isset($data['exchange_rate']) ? (float) $data['exchange_rate'] : null,
            );
            if (! $resolvedCurrency['ok']) {
                return $resolvedCurrency;
            }

            $totalForeign = (float) $preparedLines['total'];
            $totalBase = round($totalForeign * $resolvedCurrency['exchange_rate'], 4);

            $po = PurchaseOrder::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'supplier_id' => $supplier->id,
                'project_id' => $projectId,
                'po_number' => $this->numberGenerator->next($tenant->id, 'purchase_orders', 'po_number', 'PO'),
                'status' => 'DRAFT',
                'total_amount' => number_format($totalForeign, 4, '.', ''),
                'currency_code' => $resolvedCurrency['currency_code'],
                'exchange_rate' => number_format($resolvedCurrency['exchange_rate'], 6, '.', ''),
                'foreign_amount' => number_format($totalForeign, 4, '.', ''),
                'base_amount' => number_format($totalBase, 4, '.', ''),
                'expected_delivery_date' => $data['expected_delivery_date'] ?? null,
                'notes' => $data['notes'] ?? null,
                'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                'created_by' => $actor->id,
                'creator_signature' => $actor->signature_data_url,
                'creator_signed_at' => $actor->signature_data_url ? now() : null,
                'is_sample_data' => false,
            ]);

            $this->linePreparer->replace($tenant->id, $po->id, $preparedLines['rows']);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_CREATED',
                targetType: 'purchase_order',
                targetId: $po->id,
                auditMetadata: ['po_number' => $po->po_number, 'total_amount' => $preparedLines['total']],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'po' => $po->load(['branch', 'supplier', 'creator', 'lines.product'])];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, PurchaseOrder $po, array $data, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $po, $data, $ipAddress): array {
            $lockedPo = PurchaseOrder::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($po->id);

            if (! $lockedPo instanceof PurchaseOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'PO_NOT_FOUND',
                    'message' => 'Purchase Order not found.',
                ];
            }

            if ($lockedPo->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_NOT_EDITABLE',
                    'message' => 'Only DRAFT Purchase Orders can be modified.',
                ];
            }

            if (array_key_exists('supplier_id', $data)) {
                $supplier = Supplier::query()
                    ->where('tenant_id', $tenant->id)
                    ->find($data['supplier_id']);
                if (! $supplier instanceof Supplier) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'SUPPLIER_NOT_FOUND',
                        'message' => 'Selected supplier was not found or has been deleted.',
                    ];
                }
            }

            if (array_key_exists('project_id', $data)) {
                $nextProjectId = $data['project_id'] !== null && trim((string) $data['project_id']) !== ''
                    ? trim((string) $data['project_id'])
                    : null;
                if ($nextProjectId !== null && ! Project::query()->where('tenant_id', $tenant->id)->where('id', $nextProjectId)->exists()) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_PROJECT',
                        'message' => 'Selected project was not found in this tenant.',
                    ];
                }
            }

            $preparedLines = null;
            if (isset($data['lines']) && is_array($data['lines'])) {
                $projectId = isset($data['project_id']) && trim((string) $data['project_id']) !== ''
                ? trim((string) $data['project_id'])
                : null;
                if ($projectId !== null && ! Project::query()->where('tenant_id', $tenant->id)->where('id', $projectId)->exists()) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_PROJECT',
                        'message' => 'Selected project was not found in this tenant.',
                    ];
                }

                $preparedLines = $this->linePreparer->prepare($tenant->id, $data['lines']);
                if (! $preparedLines['ok']) {
                    return $preparedLines;
                }
            }

            $updates = [];
            if (array_key_exists('supplier_id', $data)) {
                $updates['supplier_id'] = $data['supplier_id'];
            }
            if (array_key_exists('project_id', $data)) {
                $updates['project_id'] = $data['project_id'] !== null && trim((string) $data['project_id']) !== ''
                    ? trim((string) $data['project_id'])
                    : null;
            }
            if (array_key_exists('expected_delivery_date', $data)) {
                $updates['expected_delivery_date'] = $data['expected_delivery_date'];
            }
            if (array_key_exists('notes', $data)) {
                $updates['notes'] = $data['notes'];
            }
            if ($preparedLines !== null) {
                $this->linePreparer->replace($tenant->id, $lockedPo->id, $preparedLines['rows']);
                $updates['total_amount'] = number_format($preparedLines['total'], 4, '.', '');
            }
            $updates += DigitalSignaturePolicy::creatorSignatureStampUpdates(
                actor: $actor,
                createdBy: $lockedPo->created_by,
                existingSignature: $lockedPo->creator_signature,
            );

            if ($updates !== []) {
                $lockedPo->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedPo->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_UPDATED',
                targetType: 'purchase_order',
                targetId: $lockedPo->id,
                auditMetadata: ['po_number' => $lockedPo->po_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'po' => $lockedPo->fresh(['branch', 'supplier', 'creator', 'lines.product'])];
        });
    }
}
