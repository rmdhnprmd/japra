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
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pos\PosDeviceQueryService;
use App\Services\Rbac\OperationalAccessGuard;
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
        private readonly PosDeviceQueryService $deviceQuery,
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

        return response()->json($this->deviceQuery->listDevices($tenant, $auth['branch']));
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
                'device' => $this->deviceQuery->serializeSummary($result['device']),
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
                'device' => $this->deviceQuery->serializeSummary($result['device']),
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
                'device' => $this->deviceQuery->serializeSummary($result['device']),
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
                'device' => $this->deviceQuery->serializeSummary($result['device']),
                'adhoc_opname_id' => $result['adhoc_opname_id'],
            ],
        ]);
    }

    /** @param list<string> $permissions */
    private function resolveAdminOrManagerBranch(
        Tenant $tenant,
        User $actor,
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
}
