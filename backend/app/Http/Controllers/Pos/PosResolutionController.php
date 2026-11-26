<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pos;

use App\Actions\Pos\PosAnomalyAndQuarantineAction;
use App\Actions\Pos\PosSyncResolutionAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Pos\ImportPosBackupRequest;
use App\Http\Requests\Pos\ReconcileQuarantineBatchRequest;
use App\Http\Requests\Pos\ResolveAnomalyAuditRequest;
use App\Http\Requests\Pos\ResolveSyncFailedItemRequest;
use App\Models\Branch;
use App\Models\OpnameConcurrentOfflineReview;
use App\Models\PosDevice;
use App\Models\PosOrderAnomalyAudit;
use App\Models\PosSyncFailedItem;
use App\Models\QuarantinedOfflineBatch;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * ERP Back-Office POS Resolution Controller:
 * - Sync Resolution Center (`pos_sync_failed_items`)
 * - Anomaly Audit Console (`pos_order_anomaly_audits`, including bidirectional QRIS conflicts & clock tampering)
 * - Concurrent Stock Opname Offline Reviews (`opname_concurrent_offline_reviews`)
 * - Emergency `.japra-pos-backup` Import & Quarantine Batch Reconciliation
 */
final class PosResolutionController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly PosSyncResolutionAction $syncResolution,
        private readonly PosAnomalyAndQuarantineAction $anomalyAndQuarantine,
    ) {}

    public function resolveFailedItem(ResolveSyncFailedItemRequest $request, string $itemId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($itemId)) {
            return response()->json(['error' => 'SYNC_ITEM_NOT_FOUND', 'message' => 'Invalid failed sync item ID.'], Response::HTTP_NOT_FOUND);
        }

        $item = PosSyncFailedItem::query()->where('tenant_id', $tenant->id)->find($itemId);
        if (! $item instanceof PosSyncFailedItem) {
            return response()->json(['error' => 'SYNC_ITEM_NOT_FOUND', 'message' => 'Failed sync item was not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.manage_shifts', 'pos.reconcile_quarantine', 'inventory.manage_products'],
            requestedBranchId: $item->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'pos_sync_failed_item', $item->id);
        }

        $result = $this->syncResolution->resolveFailedItem($tenant, $auth['branch'], $actor, $item, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_sync_failed_item', $item->id);
        }

        return response()->json(['data' => $result['item'], 'approval_item_id' => $result['approval_item_id'] ?? null, 'adhoc_opname_id' => $result['adhoc_opname_id'] ?? null]);
    }

    #[RequiresPrimaryRead]
    public function listAnomalies(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.view_reports', 'pos.manage_shifts', 'pos.reconcile_quarantine'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_order_anomaly_audit');
        }

        $branch = $auth['branch'];
        $audits = PosOrderAnomalyAudit::query()
            ->with(['branch:id,code,name', 'order:id,receipt_number,total_amount,payment_method', 'cashier:id,full_name,staff_id', 'resolver:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json(['data' => $audits]);
    }

    public function resolveAnomaly(ResolveAnomalyAuditRequest $request, string $auditId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($auditId)) {
            return response()->json(['error' => 'ANOMALY_NOT_FOUND', 'message' => 'Invalid anomaly audit ID.'], Response::HTTP_NOT_FOUND);
        }

        $audit = PosOrderAnomalyAudit::query()->where('tenant_id', $tenant->id)->find($auditId);
        if (! $audit instanceof PosOrderAnomalyAudit) {
            return response()->json(['error' => 'ANOMALY_NOT_FOUND', 'message' => 'Anomaly audit record was not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.manage_shifts', 'pos.reconcile_quarantine', 'approvals.approve_level1'],
            requestedBranchId: $audit->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'pos_order_anomaly_audit', $audit->id);
        }

        $result = $this->anomalyAndQuarantine->resolveAnomaly($tenant, $auth['branch'], $actor, $audit, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_order_anomaly_audit', $audit->id);
        }

        return response()->json(['data' => $result['audit']]);
    }

    #[RequiresPrimaryRead]
    public function listOpnameReviews(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'inventory.reconcile_offline', 'pos.view_reports', 'pos.manage_shifts'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'opname_concurrent_offline_review');
        }

        $branch = $auth['branch'];
        $reviews = OpnameConcurrentOfflineReview::query()
            ->with(['branch:id,code,name', 'opname:id,opname_number', 'product:id,sku,name,base_uom', 'order:id,receipt_number'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json(['data' => $reviews]);
    }

    public function resolveOpnameReview(Request $request, string $reviewId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:ACCEPTED_NET_ZERO,ADJUSTMENT_POSTED'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        if (! Uuid::isValid($reviewId)) {
            return response()->json(['error' => 'OPNAME_REVIEW_NOT_FOUND', 'message' => 'Invalid review ID.'], Response::HTTP_NOT_FOUND);
        }

        $review = OpnameConcurrentOfflineReview::query()->where('tenant_id', $tenant->id)->find($reviewId);
        if (! $review instanceof OpnameConcurrentOfflineReview) {
            return response()->json(['error' => 'OPNAME_REVIEW_NOT_FOUND', 'message' => 'Concurrent opname review was not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.reconcile_offline', 'inventory.stock_opname', 'pos.manage_shifts'],
            requestedBranchId: $review->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'opname_concurrent_offline_review', $review->id);
        }

        $result = $this->syncResolution->resolveConcurrentOpnameReview($tenant, $auth['branch'], $actor, $review, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'opname_concurrent_offline_review', $review->id);
        }

        return response()->json(['data' => $result['review']]);
    }

    public function importBackup(ImportPosBackupRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();
        $device = PosDevice::query()->where('tenant_id', $tenant->id)->find((string) $validated['device_id']);
        if (! $device instanceof PosDevice) {
            return response()->json(['error' => 'POS_DEVICE_NOT_FOUND', 'message' => 'Target POS device was not found.'], Response::HTTP_NOT_FOUND);
        }

        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin()) {
            $auth = $this->accessGuard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['pos.manage_shifts', 'pos.reconcile_quarantine'],
                requestedBranchId: $device->branch_id,
                isMutation: true,
                requireBranch: true,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'quarantined_offline_batch');
            }
        }

        $result = $this->anomalyAndQuarantine->importBackup($tenant, $actor, $device, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'quarantined_offline_batch');
        }

        return response()->json([
            'data' => $result['batch'],
            'imported_items' => $result['imported_items'],
            'duplicate_skipped' => $result['duplicate_skipped'],
            'envelope_verified' => $result['envelope_verified'],
        ], Response::HTTP_CREATED);
    }

    #[RequiresPrimaryRead]
    public function listQuarantinedBatches(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.reconcile_quarantine', 'pos.view_reports', 'pos.manage_shifts'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'quarantined_offline_batch');
        }

        $branch = $auth['branch'];
        $batches = QuarantinedOfflineBatch::query()
            ->with(['branch:id,code,name', 'device:id,device_name,status', 'items'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        return response()->json(['data' => $batches]);
    }

    public function reconcileQuarantinedBatch(ReconcileQuarantineBatchRequest $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($batchId)) {
            return response()->json(['error' => 'QUARANTINE_BATCH_NOT_FOUND', 'message' => 'Invalid quarantine batch ID.'], Response::HTTP_NOT_FOUND);
        }

        $batch = QuarantinedOfflineBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof QuarantinedOfflineBatch) {
            return response()->json(['error' => 'QUARANTINE_BATCH_NOT_FOUND', 'message' => 'Quarantined offline batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($batch->branch_id);
        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin()) {
            $auth = $this->accessGuard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['pos.reconcile_quarantine', 'pos.manage_shifts'],
                requestedBranchId: $batch->branch_id,
                isMutation: true,
                requireBranch: true,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'quarantined_offline_batch', $batch->id);
            }
        }

        $result = $this->anomalyAndQuarantine->reconcileQuarantinedBatch($tenant, $branch, $actor, $batch, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'quarantined_offline_batch', $batch->id);
        }

        return response()->json([
            'data' => $result['batch'],
            'approval_item_id' => $result['approval_item_id'] ?? null,
        ]);
    }
}
