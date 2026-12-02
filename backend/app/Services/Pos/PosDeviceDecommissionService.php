<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\PosShiftEvent;
use App\Models\StockOpname;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\HighRiskActionGate;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles High-Risk Force Decommission of lost/stolen POS tablets.
 */
final class PosDeviceDecommissionService
{
    public function __construct(
        private readonly HighRiskActionGate $highRiskGate,
        private readonly LedgerPostingService $ledger,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * High-risk Force Decommission Lost POS Device (requires TA 2FA + outside 24h PIN cooling + verified Auditor + Online PIN).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, device: PosDevice, adhoc_opname_id: string}|array{ok: false, response: Response}
     */
    public function forceDecommission(
        Tenant $tenant,
        User $actor,
        PosDevice $device,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if (! $actor->isTenantAdmin()) {
            return [
                'ok' => false,
                'response' => response()->json([
                    'error' => 'TENANT_ADMIN_REQUIRED',
                    'message' => 'Only Tenant Admin may execute Force Decommission Lost POS Device.',
                ], Response::HTTP_FORBIDDEN),
            ];
        }

        if ($device->status === 'DECOMMISSIONED') {
            return [
                'ok' => false,
                'response' => response()->json([
                    'error' => 'ALREADY_DECOMMISSIONED',
                    'message' => 'POS device is already decommissioned.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY),
            ];
        }

        $gateFailure = $this->highRiskGate->verify(
            tenant: $tenant,
            actor: $actor,
            actionName: 'Force Decommission Lost POS Device',
            onlinePin: trim((string) ($data['online_pin'] ?? '')),
            targetType: 'pos_device',
            targetId: $device->id,
            ipAddress: $ipAddress,
            requireAuditorEmail: true,
        );

        if ($gateFailure !== null) {
            return ['ok' => false, 'response' => $gateFailure];
        }

        $expectedCash = round((float) ($data['expected_unreconciled_cash'] ?? 0), 4);
        $reason = trim((string) $data['reason']);

        $opnameId = DB::transaction(function () use ($tenant, $actor, $device, $expectedCash, $reason, $ipAddress): string {
            $openShifts = PosShift::query()
                ->where('tenant_id', $tenant->id)
                ->where('device_id', $device->id)
                ->where('status', 'OPEN')
                ->lockForUpdate()
                ->get();

            foreach ($openShifts as $shift) {
                $shift->forceFill([
                    'status' => 'FORCE_CLOSED',
                    'closed_at' => now(),
                    'closed_by' => $actor->id,
                    'close_notes' => "Force closed on device decommission: {$reason}",
                ])->save();

                PosShiftEvent::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $shift->branch_id,
                    'pos_shift_id' => $shift->id,
                    'event_type' => 'FORCE_CLOSED',
                    'amount' => '0.0000',
                    'actor_id' => $actor->id,
                    'notes' => "Device decommissioned: {$reason}",
                    'is_sample_data' => false,
                ]);
            }

            if ($expectedCash > 0.0001) {
                $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $device->branch_id,
                    actorId: $actor->id,
                    sourceType: 'POS_DEVICE_DECOMMISSION',
                    sourceId: $device->id,
                    description: "Unreconciled cash suspense for decommissioned device {$device->device_name}",
                    lines: [
                        ['coa_code' => SystemCoaCatalog::POS_DEVICE_LOSS_SUSPENSE, 'debit' => $expectedCash, 'memo' => "Unreconciled POS Device Loss / Suspense ({$device->device_name})"],
                        ['coa_code' => SystemCoaCatalog::CASH, 'credit' => $expectedCash, 'memo' => 'Remove unrecovered POS drawer cash'],
                    ],
                );
            }

            // Revoke Sanctum tokens bound to active cashier or device
            if ($device->active_cashier_user_id !== null) {
                DB::table('personal_access_tokens')
                    ->where('tokenable_id', $device->active_cashier_user_id)
                    ->where('name', 'like', "%:{$device->id}")
                    ->delete();
            }

            $device->forceFill([
                'status' => 'DECOMMISSIONED',
                'last_shift_status' => 'FORCE_CLOSED',
                'device_token_hash' => null,
                'decommissioned_by' => $actor->id,
                'decommissioned_at' => now(),
                'decommission_reason' => $reason,
                'expected_unreconciled_cash' => number_format($expectedCash, 4, '.', ''),
            ])->save();

            $opname = StockOpname::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $device->branch_id,
                'opname_number' => $this->numberGenerator->next($tenant->id, 'stock_opnames', 'opname_number', 'OPN'),
                'status' => 'IN_PROGRESS',
                'started_at' => now(),
                'notes' => "Ad-hoc shrinkage opname triggered by Force Decommission of {$device->device_name}: {$reason}",
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $device->branch_id,
                actorId: $actor->id,
                eventType: 'POS_DEVICE_FORCE_DECOMMISSIONED',
                targetType: 'pos_device',
                targetId: $device->id,
                auditMetadata: [
                    'reason' => $reason,
                    'expected_unreconciled_cash' => $expectedCash,
                    'adhoc_opname_id' => $opname->id,
                ],
                ipAddress: $ipAddress,
            );

            return $opname->id;
        });

        return ['ok' => true, 'device' => $device->fresh('branch'), 'adhoc_opname_id' => $opnameId];
    }
}
