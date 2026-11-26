<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pos;

use App\Actions\Pos\PosAnomalyAndQuarantineAction;
use App\Actions\Pos\PosTerminalSessionAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Pos\ExchangePosHandoffRequest;
use App\Services\Pos\PosDeviceAuthService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Handles isolated POS terminal handoff exchange, full catalog/PBKDF2/lease bootstrap,
 * 5-minute heartbeat + queue reconciliation, and Online CRM customer lookup.
 */
final class PosTerminalController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly PosTerminalSessionAction $terminalSession,
        private readonly PosAnomalyAndQuarantineAction $anomalyAndQuarantine,
    ) {}

    public function exchangeHandoff(ExchangePosHandoffRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $result = $this->terminalSession->exchangeHandoff($request, (string) $validated['handoff_code']);

        return response()->json($result['body'], $result['status'] ?? 200);
    }

    #[RequiresPrimaryRead]
    public function bootstrap(Request $request): JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'pos_device');
        }

        $explicitDeviceId = $request->query('device_id') ? (string) $request->query('device_id') : null;
        $devAuth = $this->deviceAuth->authorizeDevice($tenant, $actor, $request, $explicitDeviceId);
        if (! $devAuth['ok']) {
            return $this->respondFailure($devAuth, $request, $actor, 'pos_device');
        }

        return response()->json([
            'data' => $this->terminalSession->bootstrap($tenant, $actor, $devAuth['device']),
        ]);
    }

    public function heartbeat(Request $request): JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'pos_device');
        }

        $validated = $request->validate([
            'client_time_utc' => ['nullable', 'date'],
            'manual_clock_calibrated' => ['sometimes', 'boolean'],
            'pending_queue_count' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'oldest_unsynced_tx_at' => ['nullable', 'date'],
            'pending_client_uuids' => ['nullable', 'array', 'max:250'],
            'pending_client_uuids.*' => ['uuid'],
        ]);

        $devAuth = $this->deviceAuth->authorizeDevice($tenant, $actor, $request);
        if (! $devAuth['ok']) {
            return $this->respondFailure($devAuth, $request, $actor, 'pos_device');
        }

        $result = $this->terminalSession->heartbeat($tenant, $actor, $devAuth['device'], $validated);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_device', $devAuth['device']->id);
        }

        return response()->json(['data' => $result['body']]);
    }

    #[RequiresPrimaryRead]
    public function lookupCustomers(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.operate_register', 'crm.view', 'pos.manage_shifts'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

        $result = $this->anomalyAndQuarantine->lookupCrmCustomers($tenant, (string) $request->query('q', ''));
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'customer');
        }

        return response()->json(['data' => $result['customers']]);
    }
}
