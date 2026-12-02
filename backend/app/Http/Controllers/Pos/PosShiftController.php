<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pos;

use App\Actions\Pos\ManagePosShiftAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Pos\ClosePosShiftRequest;
use App\Http\Requests\Pos\OpenPosShiftRequest;
use App\Http\Requests\Pos\PosCashMovementRequest;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Services\Pos\PosDeviceAuthService;
use App\Services\Pos\PosShiftQueryService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * POS Shift Lifecycle Controller: Listing, Open Shift / Cover Shift (12h),
 * Cash In / Cash Out, Blind Cash Count Close Register, and Force Close Shift.
 */
final class PosShiftController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly ManagePosShiftAction $manageShift,
        private readonly PosShiftQueryService $shiftQuery,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.view_reports', 'pos.manage_shifts', 'pos.operate_register'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_shift');
        }

        $status = $request->query('status') ? (string) $request->query('status') : null;

        return response()->json([
            'data' => $this->shiftQuery->listShifts($tenant, $auth['branch'], $status),
        ]);
    }

    public function open(OpenPosShiftRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, ['pos.operate_register', 'pos.manage_shifts'], null, true, true);
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'pos_shift');
        }

        $devAuth = $this->deviceAuth->authorizeDevice($tenant, $actor, $request);
        if (! $devAuth['ok']) {
            return $this->respondFailure($devAuth, $request, $actor, 'pos_device');
        }

        $device = $devAuth['device'];
        if ($device->branch_id !== $auth['branch']->id) {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($auth['branch']->id, $device->branch_id),
            ], $request, $actor, 'pos_device', $device->id);
        }

        $result = $this->manageShift->openShift($tenant, $auth['branch'], $device, $actor, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_shift');
        }

        return response()->json(['data' => $result['shift']], Response::HTTP_CREATED);
    }

    public function cashMovement(PosCashMovementRequest $request, string $shiftId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $shift = $this->findShiftOr404($tenant->id, $shiftId);
        if ($shift instanceof JsonResponse) {
            return $shift;
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, ['pos.operate_register', 'pos.manage_shifts'], $shift->branch_id, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_shift', $shift->id);
        }

        $result = $this->manageShift->recordCashMovement($tenant, $actor, $shift, $request->validated());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_shift', $shift->id);
        }

        return response()->json(['data' => $result['event']], Response::HTTP_CREATED);
    }

    public function close(ClosePosShiftRequest $request, string $shiftId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $shift = $this->findShiftOr404($tenant->id, $shiftId);
        if ($shift instanceof JsonResponse) {
            return $shift;
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, ['pos.operate_register', 'pos.manage_shifts'], $shift->branch_id, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_shift', $shift->id);
        }

        $result = $this->manageShift->closeShift($tenant, $actor, $shift, $request->validated(), false, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_shift', $shift->id);
        }

        return response()->json(['data' => $result['shift'], 'approval_item_id' => $result['approval_item_id']]);
    }

    public function forceCloseByDevice(ClosePosShiftRequest $request, string $deviceId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($deviceId)) {
            return response()->json(['error' => 'POS_DEVICE_NOT_FOUND', 'message' => 'Invalid device ID.'], Response::HTTP_NOT_FOUND);
        }

        $device = PosDevice::query()->where('tenant_id', $tenant->id)->find($deviceId);
        if (! $device instanceof PosDevice) {
            return response()->json(['error' => 'POS_DEVICE_NOT_FOUND', 'message' => 'POS device was not found.'], Response::HTTP_NOT_FOUND);
        }

        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin()) {
            $auth = $this->accessGuard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['pos.manage_shifts'],
                requestedBranchId: $device->branch_id,
                isMutation: true,
                requireBranch: true,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'pos_device', $device->id);
            }
        }

        $shift = PosShift::query()->where('tenant_id', $tenant->id)->where('device_id', $device->id)->where('status', 'OPEN')->latest('opened_at')->first();
        if (! $shift instanceof PosShift) {
            return response()->json(['error' => 'NO_OPEN_SHIFT_ON_DEVICE', 'message' => "Device {$device->device_name} has no active OPEN shift."], Response::HTTP_NOT_FOUND);
        }

        $result = $this->manageShift->closeShift($tenant, $actor, $shift, $request->validated(), true, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_shift', $shift->id);
        }

        return response()->json(['data' => $result['shift'], 'approval_item_id' => $result['approval_item_id']]);
    }

    private function findShiftOr404(string $tenantId, string $shiftId): PosShift|JsonResponse
    {
        if (! Uuid::isValid($shiftId)) {
            return response()->json(['error' => 'POS_SHIFT_NOT_FOUND', 'message' => 'Invalid shift ID.'], Response::HTTP_NOT_FOUND);
        }

        $shift = PosShift::query()->where('tenant_id', $tenantId)->find($shiftId);
        if (! $shift instanceof PosShift) {
            return response()->json(['error' => 'POS_SHIFT_NOT_FOUND', 'message' => 'POS shift was not found.'], Response::HTTP_NOT_FOUND);
        }

        return $shift;
    }
}
