<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\PurchaseRequisition;
use App\Models\PurchaseRfq;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Request for Quotation (RFQ) draft creation, updates, opening, and cancellation.
 */
final class PurchaseRfqDraftHandler
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly PurchaseRfqSupport $support,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        if ($block = $this->sodEngine->strictTaCreateBlocked($tenant, $actor)) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $block];
        }

        $prId = ! empty($data['purchase_requisition_id']) ? (string) $data['purchase_requisition_id'] : null;
        $prCheck = $this->support->validateRequisitionLink($tenant->id, $branch->id, $prId);
        if (! $prCheck['ok']) {
            return $prCheck;
        }

        /** @var ?PurchaseRequisition $pr */
        $pr = $prCheck['requisition'];
        $rawLines = ! empty($data['lines']) && is_array($data['lines'])
            ? $data['lines']
            : ($pr instanceof PurchaseRequisition ? $this->support->linesFromRequisition($pr) : []);
        if ($rawLines === []) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_EMPTY_LINES', 'message' => 'RFQ requires at least one product line.'];
        }

        $lineCheck = $this->support->validateLines($tenant->id, $rawLines);
        if (! $lineCheck['ok']) {
            return $lineCheck;
        }

        $supplierIds = array_values(array_unique(array_map('strval', (array) ($data['supplier_ids'] ?? []))));
        if ($err = $this->support->validateSuppliers($tenant->id, $supplierIds)) {
            return $err;
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $prId, $lineCheck, $supplierIds, $ipAddress): array {
            $rfq = PurchaseRfq::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'purchase_requisition_id' => $prId,
                'rfq_number' => $this->numberGenerator->next($tenant->id, 'purchase_rfqs', 'rfq_number', 'RFQ'),
                'title' => trim((string) $data['title']),
                'status' => 'DRAFT',
                'submission_deadline' => $data['submission_deadline'] ?? null,
                'notes' => $this->support->cleanNullable($data['notes'] ?? null),
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $this->support->syncLines($tenant->id, $rfq->id, $lineCheck['rows'], replaceExisting: false);
            $this->support->syncVendors($tenant->id, $rfq->id, $supplierIds, replaceExisting: false);
            $this->auditLogger->logTenantEvent($tenant->id, $branch->id, $actor->id, 'PURCHASE_RFQ_CREATED', null, 'purchase_rfq', $rfq->id, ['rfq_number' => $rfq->rfq_number, 'vendor_count' => count($supplierIds)], $ipAddress);

            return ['ok' => true, 'rfq' => $this->support->freshRfq($rfq)];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, PurchaseRfq $rfq, array $data, ?string $ipAddress = null): array
    {
        $prId = array_key_exists('purchase_requisition_id', $data)
            ? (! empty($data['purchase_requisition_id']) ? (string) $data['purchase_requisition_id'] : null)
            : $rfq->purchase_requisition_id;
        $prCheck = $this->support->validateRequisitionLink($tenant->id, $rfq->branch_id, $prId);
        if (! $prCheck['ok']) {
            return $prCheck;
        }

        $lineCheck = $this->support->validateLines($tenant->id, (array) $data['lines']);
        if (! $lineCheck['ok']) {
            return $lineCheck;
        }

        $supplierIds = array_values(array_unique(array_map('strval', (array) $data['supplier_ids'])));
        if ($err = $this->support->validateSuppliers($tenant->id, $supplierIds)) {
            return $err;
        }

        return DB::transaction(function () use ($tenant, $actor, $rfq, $data, $prId, $lineCheck, $supplierIds, $ipAddress): array {
            $lockedRfq = PurchaseRfq::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($rfq->id);
            if (! $lockedRfq instanceof PurchaseRfq) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'RFQ_NOT_FOUND', 'message' => 'Request for Quotation not found.'];
            }
            if ($lockedRfq->status !== 'DRAFT') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_NOT_EDITABLE', 'message' => 'Only DRAFT RFQs can be edited.'];
            }

            $lockedRfq->forceFill([
                'purchase_requisition_id' => $prId,
                'title' => trim((string) $data['title']),
                'submission_deadline' => $data['submission_deadline'] ?? null,
                'notes' => $this->support->cleanNullable($data['notes'] ?? null),
            ])->save();

            $this->support->syncLines($tenant->id, $lockedRfq->id, $lineCheck['rows'], replaceExisting: true);
            $this->support->syncVendors($tenant->id, $lockedRfq->id, $supplierIds, replaceExisting: true);
            $this->auditLogger->logTenantEvent($tenant->id, $lockedRfq->branch_id, $actor->id, 'PURCHASE_RFQ_UPDATED', null, 'purchase_rfq', $lockedRfq->id, ['rfq_number' => $lockedRfq->rfq_number, 'vendor_count' => count($supplierIds)], $ipAddress);

            return ['ok' => true, 'rfq' => $this->support->freshRfq($lockedRfq)];
        });
    }

    /** @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, error: string, message: string} */
    public function open(Tenant $tenant, User $actor, PurchaseRfq $rfq, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $rfq, $ipAddress): array {
            $lockedRfq = PurchaseRfq::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($rfq->id);
            if (! $lockedRfq instanceof PurchaseRfq) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'RFQ_NOT_FOUND', 'message' => 'Request for Quotation not found.'];
            }
            if ($lockedRfq->status !== 'DRAFT') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_NOT_OPENABLE', 'message' => 'Only DRAFT RFQs can be opened for vendor quotations.'];
            }
            if ($lockedRfq->lines()->count() === 0 || $lockedRfq->vendors()->count() === 0) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_INCOMPLETE', 'message' => 'RFQ requires at least one item line and one invited supplier before opening.'];
            }

            $lockedRfq->forceFill(['status' => 'OPEN'])->save();
            $this->auditLogger->logTenantEvent($tenant->id, $lockedRfq->branch_id, $actor->id, 'PURCHASE_RFQ_OPENED', null, 'purchase_rfq', $lockedRfq->id, ['rfq_number' => $lockedRfq->rfq_number], $ipAddress);

            return ['ok' => true, 'rfq' => $this->support->freshRfq($lockedRfq)];
        });
    }

    /** @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, error: string, message: string} */
    public function cancel(Tenant $tenant, User $actor, PurchaseRfq $rfq, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $rfq, $ipAddress): array {
            $lockedRfq = PurchaseRfq::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($rfq->id);
            if (! $lockedRfq instanceof PurchaseRfq) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'RFQ_NOT_FOUND', 'message' => 'Request for Quotation not found.'];
            }
            if (! in_array($lockedRfq->status, ['DRAFT', 'OPEN', 'EVALUATING'], true)) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_NOT_CANCELLABLE', 'message' => 'Awarded or already cancelled RFQs cannot be cancelled.'];
            }

            $lockedRfq->forceFill(['status' => 'CANCELLED'])->save();
            $this->auditLogger->logTenantEvent($tenant->id, $lockedRfq->branch_id, $actor->id, 'PURCHASE_RFQ_CANCELLED', null, 'purchase_rfq', $lockedRfq->id, ['rfq_number' => $lockedRfq->rfq_number], $ipAddress);

            return ['ok' => true, 'rfq' => $this->support->freshRfq($lockedRfq)];
        });
    }
}
