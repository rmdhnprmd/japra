<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\StockAdjustment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Submits Stock Adjustments to Approvals and handles DRAFT cancellation.
 */
final class TransitionStockAdjustmentAction
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, adjustment: StockAdjustment, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, StockAdjustment $adjustment, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $adjustment, $ipAddress): array {
            $locked = StockAdjustment::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($adjustment->id);

            if (! $locked instanceof StockAdjustment || $locked->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'ADJUSTMENT_NOT_SUBMITTABLE',
                    'message' => 'Only DRAFT stock adjustments can be submitted for approval.',
                ];
            }

            $locked->load('lines');
            if ($locked->lines->isEmpty()) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'ADJUSTMENT_EMPTY_LINES',
                    'message' => 'Add at least one SKU line before submitting the stock adjustment.',
                ];
            }

            $absImpact = round(abs((float) $locked->total_value_impact), 2);
            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'STOCK_ADJUSTMENT',
                'subject_id' => $locked->id,
                'subject_reference' => $locked->adjustment_number,
                'subject_summary' => sprintf(
                    'Stock Adjustment %s (%s, %d SKUs, impact Rp %s)',
                    $locked->adjustment_number,
                    $locked->reason_code,
                    $locked->lines->count(),
                    number_format($absImpact, 0, ',', '.'),
                ),
                'amount' => $absImpact,
            ], $ipAddress);

            if (! $approval['ok']) {
                return $approval;
            }

            $locked->forceFill([
                'status' => 'PENDING_APPROVAL',
                'submitted_at' => now(),
            ])->save();

            return [
                'ok' => true,
                'adjustment' => $locked->fresh(['branch', 'creator', 'approver', 'lines.product']),
                'approval_item' => $approval['item'],
            ];
        });
    }

    /**
     * @return array{ok: true, adjustment: StockAdjustment}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, StockAdjustment $adjustment, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $adjustment, $ipAddress): array {
            $locked = StockAdjustment::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($adjustment->id);

            if (! $locked instanceof StockAdjustment || $locked->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'ADJUSTMENT_NOT_CANCELLABLE',
                    'message' => 'Only DRAFT stock adjustments can be cancelled.',
                ];
            }

            $locked->forceFill([
                'status' => 'CANCELLED',
                'cancelled_at' => now(),
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: 'STOCK_ADJUSTMENT_CANCELLED',
                targetType: 'stock_adjustment',
                targetId: $locked->id,
                auditMetadata: ['adjustment_number' => $locked->adjustment_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'adjustment' => $locked->fresh(['branch', 'creator', 'approver', 'lines.product'])];
        });
    }
}
