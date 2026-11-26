<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pos;

use App\Actions\Pos\ManagePosDeviceAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Pos\ForceDecommissionDeviceRequest;
use App\Http\Requests\Pos\PairPosDeviceRequest;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\Tenant;
use App\Models\TenantPaymentConfig;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages POS terminal registry, device pairing, Trial SANDBOX-POS-01 provisioning,
 * EOEK rotation, and High-Risk Force Decommission of lost POS devices.
 */
final class PosDeviceController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManagePosDeviceAction $manageDevice,
        private readonly WorkspaceQuotaService $quotaService,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id') ? (string) $request->query('branch_id') : null;

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.view_reports', 'pos.manage_shifts', 'pos.reconcile_quarantine', 'pos.operate_register'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_device');
        }

        $branch = $auth['branch'];
        $devices = PosDevice::query()
            ->with(['branch:id,code,name', 'activeCashier:id,full_name,staff_id'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('is_sandbox')
            ->orderBy('device_name')
            ->get();

        $openShiftsByDevice = PosShift::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'OPEN')
            ->with('cashier:id,full_name,staff_id')
            ->get()
            ->keyBy('device_id');

        $payConfig = TenantPaymentConfig::query()->where('tenant_id', $tenant->id)->first();
        $entitlements = $this->quotaService->entitlementsForTier($tenant->subscription_tier);

        return response()->json([
            'data' => $devices->map(static function (PosDevice $d) use ($openShiftsByDevice): array {
                $openShift = $openShiftsByDevice->get($d->id);

                return [
                    'id' => $d->id,
                    'branch_id' => $d->branch_id,
                    'branch_name' => $d->branch?->name,
                    'branch_code' => $d->branch?->code,
                    'device_name' => $d->device_name,
                    'is_sandbox' => (bool) $d->is_sandbox,
                    'status' => $d->status,
                    'eoek_last4' => $d->eoek_last4,
                    'eoek_version' => (int) $d->eoek_version,
                    'pending_queue_count' => (int) $d->pending_queue_count,
                    'oldest_unsynced_tx_at' => $d->oldest_unsynced_tx_at?->toIso8601String(),
                    'last_synced_at' => $d->last_synced_at?->toIso8601String(),
                    'token_expires_at' => $d->token_expires_at?->toIso8601String(),
                    'last_shift_status' => $d->last_shift_status,
                    'active_cashier_name' => $d->activeCashier?->full_name,
                    'decommissioned_at' => $d->decommissioned_at?->toIso8601String(),
                    'decommission_reason' => $d->decommission_reason,
                    'open_shift' => $openShift ? [
                        'id' => $openShift->id,
                        'shift_number' => $openShift->shift_number,
                        'is_cover_shift' => (bool) $openShift->is_cover_shift,
                        'cover_shift_expires_at' => $openShift->cover_shift_expires_at?->toIso8601String(),
                        'cashier_name' => $openShift->cashier?->full_name,
                        'opened_at' => $openShift->opened_at?->toIso8601String(),
                    ] : null,
                ];
            })->values()->all(),
            'meta' => [
                'max_pos_devices_per_branch' => $entitlements['max_pos_devices_per_branch'],
                'subscription_tier' => $tenant->subscription_tier,
                'xendit_enabled' => $payConfig?->is_enabled ?? false,
            ],
        ]);
    }

    public function pair(PairPosDeviceRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();
        $branch = $this->resolveAdminOrManagerBranch($tenant, $actor, $validated['branch_id'] ?? null, ['pos.manage_shifts'], $request);

        if ($branch instanceof JsonResponse) {
            return $branch;
        }

        $result = $this->manageDevice->pairDevice($tenant, $branch, $actor, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_device');
        }

        return response()->json([
            'data' => [
                'device' => $this->serializeDeviceSummary($result['device']),
                'eoek' => $result['eoek'],
                'device_token' => $result['device_token'],
                'quota_lease' => $result['quota_lease'],
            ],
        ], Response::HTTP_CREATED);
    }

    public function provisionSandbox(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->input('branch_id') ? (string) $request->input('branch_id') : null;
        $branch = $this->resolveAdminOrManagerBranch($tenant, $actor, $requestedBranchId, ['pos.manage_shifts', 'pos.operate_register'], $request);

        if ($branch instanceof JsonResponse) {
            return $branch;
        }

        $result = $this->manageDevice->provisionSandbox($tenant, $branch, $actor);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_device');
        }

        return response()->json([
            'data' => [
                'device' => $this->serializeDeviceSummary($result['device']),
                'quota_lease' => $result['quota_lease'],
            ],
        ]);
    }

    public function rotateEoek(Request $request, string $deviceId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $device = $this->findDeviceOr404($tenant->id, $deviceId);
        if ($device instanceof JsonResponse) {
            return $device;
        }

        $branch = $this->resolveAdminOrManagerBranch($tenant, $actor, $device->branch_id, ['pos.manage_shifts'], $request);
        if ($branch instanceof JsonResponse) {
            return $branch;
        }

        $result = $this->manageDevice->rotateEoek($tenant, $actor, $device, $request->ip());

        return response()->json([
            'data' => [
                'device' => $this->serializeDeviceSummary($result['device']),
                'eoek' => $result['eoek'],
            ],
        ]);
    }

    public function forceDecommission(ForceDecommissionDeviceRequest $request, string $deviceId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $device = $this->findDeviceOr404($tenant->id, $deviceId);
        if ($device instanceof JsonResponse) {
            return $device;
        }

        $result = $this->manageDevice->forceDecommission($tenant, $actor, $device, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $result['response'];
        }

        return response()->json([
            'data' => [
                'device' => $this->serializeDeviceSummary($result['device']),
                'adhoc_opname_id' => $result['adhoc_opname_id'],
            ],
        ]);
    }

    /**
     * @param  list<string>  $permissions
     */
    private function resolveAdminOrManagerBranch(
        Tenant $tenant,
        \App\Models\User $actor,
        ?string $requestedBranchId,
        array $permissions,
        Request $request,
    ): Branch|JsonResponse {
        $actor->loadMissing('roles');
        if ($actor->isTenantAdmin()) {
            $branchId = $requestedBranchId ?: ($actor->acting_as_bm_branch_id ?: $actor->branch_id);
            $branch = $branchId !== null
                ? Branch::query()->where('tenant_id', $tenant->id)->find($branchId)
                : Branch::query()->where('tenant_id', $tenant->id)->orderBy('created_at')->first();

            if (! $branch instanceof Branch) {
                return response()->json(['error' => 'BRANCH_REQUIRED', 'message' => 'Valid branch is required.'], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            return $branch;
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $permissions,
            requestedBranchId: $requestedBranchId,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'pos_device');
        }

        return $auth['branch'];
    }

    private function findDeviceOr404(string $tenantId, string $deviceId): PosDevice|JsonResponse
    {
        if (! Uuid::isValid($deviceId)) {
            return response()->json(['error' => 'POS_DEVICE_NOT_FOUND', 'message' => 'Invalid POS device ID.'], Response::HTTP_NOT_FOUND);
        }

        $device = PosDevice::query()->where('tenant_id', $tenantId)->find($deviceId);
        if (! $device instanceof PosDevice) {
            return response()->json(['error' => 'POS_DEVICE_NOT_FOUND', 'message' => 'POS device was not found.'], Response::HTTP_NOT_FOUND);
        }

        return $device;
    }

    /** @return array<string, mixed> */
    private function serializeDeviceSummary(PosDevice $d): array
    {
        return [
            'id' => $d->id,
            'branch_id' => $d->branch_id,
            'branch_name' => $d->branch?->name,
            'branch_code' => $d->branch?->code,
            'device_name' => $d->device_name,
            'is_sandbox' => (bool) $d->is_sandbox,
            'status' => $d->status,
            'eoek_last4' => $d->eoek_last4,
            'eoek_version' => (int) $d->eoek_version,
            'token_expires_at' => $d->token_expires_at?->toIso8601String(),
        ];
    }
}
