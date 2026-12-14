<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Product;
use App\Models\PurchaseRequisition;
use App\Models\PurchaseRequisitionLine;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Purchase Requisition draft creation, editing, approval submission, and cancellation.
 */
final class PurchaseRequisitionDraftHandler
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, requisition: PurchaseRequisition}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        if ($block = $this->sodEngine->strictTaCreateBlocked($tenant, $actor)) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $block];
        }

        $prepared = $this->prepareLines($tenant->id, $data['lines']);
        if (! $prepared['ok']) {
            return $prepared;
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $prepared, $ipAddress): array {
            $pr = PurchaseRequisition::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'pr_number' => $this->numberGenerator->next($tenant->id, 'purchase_requisitions', 'pr_number', 'PR'),
                'status' => 'DRAFT',
                'priority' => strtoupper((string) ($data['priority'] ?? 'NORMAL')),
                'needed_by_date' => $data['needed_by_date'] ?? null,
                'estimated_total' => number_format($prepared['total'], 4, '.', ''),
                'department_or_cost_center' => $this->cleanNullable($data['department_or_cost_center'] ?? null),
                'justification' => $this->cleanNullable($data['justification'] ?? null),
                'notes' => $this->cleanNullable($data['notes'] ?? null),
                'requested_by' => $actor->id,
                'requester_signature' => $actor->signature_data_url,
                'requester_signed_at' => $actor->signature_data_url ? now() : null,
                'is_sample_data' => false,
            ]);

            $this->replaceLines($tenant->id, $pr->id, $prepared['rows'], replaceExisting: false);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PURCHASE_REQUISITION_CREATED',
                targetType: 'purchase_requisition',
                targetId: $pr->id,
                auditMetadata: ['pr_number' => $pr->pr_number, 'estimated_total' => $prepared['total']],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'requisition' => $this->freshRequisition($pr)];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, requisition: PurchaseRequisition}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, PurchaseRequisition $pr, array $data, ?string $ipAddress = null): array
    {
        $prepared = $this->prepareLines($tenant->id, $data['lines']);
        if (! $prepared['ok']) {
            return $prepared;
        }

        return DB::transaction(function () use ($tenant, $actor, $pr, $data, $prepared, $ipAddress): array {
            $lockedPr = PurchaseRequisition::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($pr->id);
            if (! $lockedPr instanceof PurchaseRequisition) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'PR_NOT_FOUND', 'message' => 'Purchase Requisition not found.'];
            }
            if ($lockedPr->status !== 'DRAFT') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PR_NOT_EDITABLE', 'message' => 'Only DRAFT Purchase Requisitions can be edited.'];
            }

            $lockedPr->forceFill([
                'priority' => strtoupper((string) ($data['priority'] ?? $lockedPr->priority)),
                'needed_by_date' => $data['needed_by_date'] ?? null,
                'estimated_total' => number_format($prepared['total'], 4, '.', ''),
                'department_or_cost_center' => $this->cleanNullable($data['department_or_cost_center'] ?? null),
                'justification' => $this->cleanNullable($data['justification'] ?? null),
                'notes' => $this->cleanNullable($data['notes'] ?? null),
            ])->save();

            $this->replaceLines($tenant->id, $lockedPr->id, $prepared['rows'], replaceExisting: true);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedPr->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_REQUISITION_UPDATED',
                targetType: 'purchase_requisition',
                targetId: $lockedPr->id,
                auditMetadata: ['pr_number' => $lockedPr->pr_number, 'estimated_total' => $prepared['total']],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'requisition' => $this->freshRequisition($lockedPr)];
        });
    }

    /**
     * @return array{ok: true, requisition: PurchaseRequisition, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, PurchaseRequisition $pr, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $pr, $ipAddress): array {
            $lockedPr = PurchaseRequisition::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($pr->id);
            if (! $lockedPr instanceof PurchaseRequisition) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'PR_NOT_FOUND', 'message' => 'Purchase Requisition not found.'];
            }
            if ($lockedPr->status !== 'DRAFT') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PR_NOT_SUBMITTABLE', 'message' => 'Only DRAFT Purchase Requisitions can be submitted for approval.'];
            }

            $lockedPr->load('lines');
            if ($lockedPr->lines->isEmpty()) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PR_EMPTY_LINES', 'message' => 'Purchase Requisition requires at least one line item.'];
            }

            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'PURCHASE_REQUISITION',
                'subject_id' => $lockedPr->id,
                'subject_reference' => $lockedPr->pr_number,
                'subject_summary' => sprintf('PR %s (%d items)', $lockedPr->pr_number, $lockedPr->lines->count()),
                'amount' => round((float) $lockedPr->estimated_total, 2),
            ], $ipAddress);

            if (! $approval['ok']) {
                return $approval;
            }

            $updates = [
                'status' => 'PENDING_APPROVAL',
                'submitted_at' => now(),
            ];
            if ($lockedPr->requester_signature === null && $actor->signature_data_url !== null) {
                $updates['requester_signature'] = $actor->signature_data_url;
                $updates['requester_signed_at'] = now();
            }
            $lockedPr->forceFill($updates)->save();

            return [
                'ok' => true,
                'requisition' => $this->freshRequisition($lockedPr),
                'approval_item' => $approval['item'],
            ];
        });
    }

    /**
     * @return array{ok: true, requisition: PurchaseRequisition}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, PurchaseRequisition $pr, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $pr, $ipAddress): array {
            $lockedPr = PurchaseRequisition::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($pr->id);
            if (! $lockedPr instanceof PurchaseRequisition) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'PR_NOT_FOUND', 'message' => 'Purchase Requisition not found.'];
            }
            if ($lockedPr->status !== 'DRAFT') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PR_NOT_CANCELLABLE', 'message' => 'Only DRAFT Purchase Requisitions can be cancelled.'];
            }

            $lockedPr->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedPr->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_REQUISITION_CANCELLED',
                targetType: 'purchase_requisition',
                targetId: $lockedPr->id,
                auditMetadata: ['pr_number' => $lockedPr->pr_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'requisition' => $this->freshRequisition($lockedPr)];
        });
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     * @return array{ok: true, rows: list<array<string, mixed>>, total: float}|array{ok: false, status: int, error: string, message: string}
     */
    private function prepareLines(string $tenantId, array $lines): array
    {
        $productIds = array_values(array_unique(array_map(static fn (array $l): string => (string) $l['product_id'], $lines)));
        $products = Product::query()->where('tenant_id', $tenantId)->whereIn('id', $productIds)->pluck('id')->all();
        if (count($products) !== count($productIds)) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PRODUCT_NOT_FOUND', 'message' => 'One or more requisition lines reference an unknown product.'];
        }

        $supplierIds = array_values(array_unique(array_filter(array_map(static fn (array $l): ?string => ! empty($l['preferred_supplier_id']) ? (string) $l['preferred_supplier_id'] : null, $lines))));
        if ($supplierIds !== []) {
            $foundSuppliers = Supplier::query()->where('tenant_id', $tenantId)->whereIn('id', $supplierIds)->count();
            if ($foundSuppliers !== count($supplierIds)) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'SUPPLIER_NOT_FOUND', 'message' => 'One or more preferred suppliers were not found or deleted.'];
            }
        }

        $rows = [];
        $total = 0.0;
        foreach ($lines as $line) {
            $qty = round((float) $line['qty_requested'], 4);
            $unitPrice = isset($line['estimated_unit_price']) ? round((float) $line['estimated_unit_price'], 4) : 0.0;
            $lineTotal = round($qty * $unitPrice, 4);
            $total += $lineTotal;

            $rows[] = [
                'product_id' => (string) $line['product_id'],
                'qty_requested' => number_format($qty, 4, '.', ''),
                'estimated_unit_price' => number_format($unitPrice, 4, '.', ''),
                'estimated_line_total' => number_format($lineTotal, 4, '.', ''),
                'preferred_supplier_id' => ! empty($line['preferred_supplier_id']) ? (string) $line['preferred_supplier_id'] : null,
                'notes' => $this->cleanNullable($line['notes'] ?? null),
            ];
        }

        return ['ok' => true, 'rows' => $rows, 'total' => round($total, 4)];
    }

    /** @param list<array<string, mixed>> $rows */
    private function replaceLines(string $tenantId, string $prId, array $rows, bool $replaceExisting): void
    {
        if ($replaceExisting) {
            PurchaseRequisitionLine::query()->where('tenant_id', $tenantId)->where('purchase_requisition_id', $prId)->delete();
        }
        foreach ($rows as $row) {
            PurchaseRequisitionLine::create(['id' => Uuid::v7()->toRfc4122(), 'tenant_id' => $tenantId, 'purchase_requisition_id' => $prId, ...$row]);
        }
    }

    private function freshRequisition(PurchaseRequisition $pr): PurchaseRequisition
    {
        return $pr->fresh(['branch', 'requester', 'approver', 'lines.product', 'lines.preferredSupplier', 'rfqs', 'purchaseOrders']);
    }

    private function cleanNullable(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }
}
