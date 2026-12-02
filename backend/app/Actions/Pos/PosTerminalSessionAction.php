<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\PosDevice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pos\PosHandoffExchangeService;
use App\Services\Pos\PosTerminalBootstrapService;
use App\Services\Pos\PosTerminalHeartbeatService;
use Illuminate\Http\Request;

/**
 * Handles POS cross-subdomain handoff exchange (`POST /api/pos/auth/exchange-handoff`),
 * bootstrap payload (`GET /api/pos/bootstrap`), and heartbeat + queue reconciliation (`POST /api/pos/heartbeat`).
 */
final class PosTerminalSessionAction
{
    public function __construct(
        private readonly PosHandoffExchangeService $handoffExchange,
        private readonly PosTerminalBootstrapService $bootstrapService,
        private readonly PosTerminalHeartbeatService $heartbeatService,
    ) {}

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, status: int, body: array<string, mixed>}
     */
    public function exchangeHandoff(Request $request, string $handoffCode): array
    {
        return $this->handoffExchange->exchangeHandoff($request, $handoffCode);
    }

    /**
     * @return array<string, mixed>
     */
    public function bootstrap(Tenant $tenant, User $actor, PosDevice $device): array
    {
        return $this->bootstrapService->bootstrap($tenant, $actor, $device);
    }

    /**
     * Updates device queue telemetry, extends token lifetime, detects clock drift, and returns
     * canonical local IndexedDB reconciliation arrays (`committed_client_uuids`, `resolved_client_uuids`, `quarantined_acknowledged_uuids`).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function heartbeat(Tenant $tenant, User $actor, PosDevice $device, array $data): array
    {
        return $this->heartbeatService->heartbeat($tenant, $actor, $device, $data);
    }

    /**
     * @param  list<string>  $candidateUuids
     * @return array{committed_client_uuids: list<string>, resolved_client_uuids: list<string>, quarantined_acknowledged_uuids: list<string>}
     */
    public function reconcileClientUuids(string $tenantId, string $deviceId, array $candidateUuids = []): array
    {
        return $this->heartbeatService->reconcileClientUuids($tenantId, $deviceId, $candidateUuids);
    }
}
