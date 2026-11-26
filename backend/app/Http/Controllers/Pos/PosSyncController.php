<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pos;

use App\Actions\Pos\SyncPosBatchAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Pos\SyncPosBatchRequest;
use App\Models\Branch;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Services\Pos\PosDeviceAuthService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * POS Offline Sync Controller implementing Durable Inbox Before ACK (`202 Accepted`),
 * Batch Reconciliation polling, and Sync Queue / Failed Items listing for ERP Sync Resolution Center.
 */
final class PosSyncController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly SyncPosBatchAction $syncAction,
    ) {}

    #[RequiresPrimaryRead]
    public function inbox(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.view_reports', 'pos.manage_shifts', 'pos.reconcile_quarantine', 'pos.operate_register'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_sync_inbox');
        }

        $branch = $auth['branch'];
        $batches = PosSyncInbox::query()
            ->with(['branch:id,code,name', 'device:id,device_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('received_at')
            ->limit(50)
            ->get();

        $failedItems = PosSyncFailedItem::query()
            ->with(['branch:id,code,name', 'inbox.device:id,device_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json([
            'data' => [
                'batches' => $batches->map(static fn (PosSyncInbox $b): array => [
                    'id' => $b->id,
                    'branch_id' => $b->branch_id,
                    'branch_name' => $b->branch?->name,
                    'device_id' => $b->device_id,
                    'device_name' => $b->device?->device_name,
                    'batch_idempotency_key' => $b->batch_idempotency_key,
                    'status' => $b->status,
                    'failed_reason' => $b->failed_reason,
                    'received_at' => $b->received_at?->toIso8601String(),
                    'committed_at' => $b->committed_at?->toIso8601String(),
                    'receipt_count' => count((array) ($b->payload['orders'] ?? [])),
                ])->values()->all(),
                'failed_items' => $failedItems->map(static fn (PosSyncFailedItem $f): array => [
                    'id' => $f->id,
                    'branch_id' => $f->branch_id,
                    'branch_name' => $f->branch?->name,
                    'device_id' => $f->inbox?->device_id ?? '',
                    'device_name' => $f->inbox?->device?->device_name,
                    'pos_sync_inbox_id' => $f->pos_sync_inbox_id,
                    'client_generated_uuid' => $f->client_generated_uuid,
                    'receipt_number' => $f->receipt_number,
                    'error_code' => $f->error_code,
                    'failure_reason' => $f->failure_reason,
                    'item_status' => $f->item_status,
                    'resolution_action' => $f->resolution_action,
                    'approval_item_id' => $f->approval_item_id,
                    'payload' => $f->payload,
                    'created_at' => $f->created_at?->toIso8601String(),
                    'resolved_at' => $f->resolved_at?->toIso8601String(),
                ])->values()->all(),
            ],
        ]);
    }

    public function sync(SyncPosBatchRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $devAuth = $this->deviceAuth->authorizeDevice($tenant, $actor, $request, null, allowDecommissioned: true);
        if (! $devAuth['ok']) {
            return $this->respondFailure($devAuth, $request, $actor, 'pos_device');
        }

        $device = $devAuth['device'];
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.operate_register', 'pos.manage_shifts'],
            requestedBranchId: $device->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_sync_inbox');
        }

        $validated = $request->validated();
        $batchKey = (string) ($validated['batch_idempotency_key'] ?? $request->header('Idempotency-Key') ?: Uuid::v7()->toRfc4122());

        $result = $this->syncAction->ingestBatch($tenant, $actor, $device, $batchKey, $validated, $request->ip());

        return response()->json($result['body'], $result['http_status']);
    }

    #[RequiresPrimaryRead]
    public function batchStatus(Request $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.operate_register', 'pos.manage_shifts', 'pos.view_reports'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_sync_inbox');
        }

        $status = $this->syncAction->getBatchStatus($tenant, $batchId);
        if ($status === null) {
            return response()->json(['error' => 'SYNC_BATCH_NOT_FOUND', 'message' => 'POS sync batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['data' => $status]);
    }
}
