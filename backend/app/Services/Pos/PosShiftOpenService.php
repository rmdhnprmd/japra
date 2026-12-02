<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\SecurityErrorCode;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\PosShiftEvent;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles POS Shift Open, Manager Cover Shift initiation, and Cash In/Out movements.
 */
final class PosShiftOpenService
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, shift: PosShift}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function openShift(Tenant $tenant, Branch $branch, PosDevice $device, User $actor, array $data, ?string $ipAddress = null): array
    {
        $existingOpen = PosShift::query()
            ->where('tenant_id', $tenant->id)
            ->where('device_id', $device->id)
            ->where('status', 'OPEN')
            ->first();

        if ($existingOpen instanceof PosShift) {
            return [
                'ok' => false,
                'status' => Response::HTTP_CONFLICT,
                'error' => 'SHIFT_ALREADY_OPEN',
                'message' => "Device {$device->device_name} already has an OPEN shift ({$existingOpen->shift_number}). Close it first.",
            ];
        }

        $isCoverShift = (bool) ($data['is_cover_shift'] ?? false);
        $actor->loadMissing('roles');

        if ($isCoverShift && ! $actor->hasRole('BRANCH_MANAGER') && ! $actor->isTenantAdmin()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'COVER_SHIFT_MANAGER_ONLY',
                'message' => 'Only Branch Managers or Tenant Admin can initiate a Cover Shift.',
            ];
        }

        if ($isCoverShift && trim((string) ($data['cover_shift_reason'] ?? '')) === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'COVER_SHIFT_REASON_REQUIRED',
                'message' => 'A written reason is required to start a Manager Cover Shift.',
            ];
        }

        $clientUuid = (string) ($data['client_generated_uuid'] ?? Uuid::v7()->toRfc4122());
        $openingFloat = round((float) ($data['opening_cash_float'] ?? 0), 4);
        $openedAt = ! empty($data['opened_at']) ? Carbon::parse((string) $data['opened_at']) : now();

        $shift = DB::transaction(function () use ($tenant, $branch, $device, $actor, $isCoverShift, $data, $clientUuid, $openingFloat, $openedAt, $ipAddress): PosShift {
            $shift = PosShift::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'device_id' => $device->id,
                'cashier_user_id' => $actor->id,
                'client_generated_uuid' => $clientUuid,
                'shift_number' => $this->numberGenerator->next($tenant->id, 'pos_shifts', 'shift_number', 'SH'),
                'is_cover_shift' => $isCoverShift,
                'cover_shift_reason' => $isCoverShift ? trim((string) $data['cover_shift_reason']) : null,
                'cover_shift_expires_at' => $isCoverShift ? $openedAt->copy()->addHours(12) : null,
                'opening_cash_float' => number_format($openingFloat, 4, '.', ''),
                'status' => 'OPEN',
                'opened_at' => $openedAt,
                'is_sample_data' => false,
            ]);

            PosShiftEvent::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shift->id,
                'client_generated_uuid' => $clientUuid,
                'event_type' => 'OPENED',
                'amount' => number_format($openingFloat, 4, '.', ''),
                'actor_id' => $actor->id,
                'notes' => $isCoverShift ? 'Cover Shift: '.trim((string) $data['cover_shift_reason']) : 'Register opened',
                'is_sample_data' => false,
            ]);

            $device->forceFill([
                'last_shift_status' => 'OPEN',
                'active_cashier_user_id' => $actor->id,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: $isCoverShift ? 'POS_COVER_SHIFT_OPENED' : 'POS_SHIFT_OPENED',
                targetType: 'pos_shift',
                targetId: $shift->id,
                auditMetadata: [
                    'shift_number' => $shift->shift_number,
                    'opening_cash_float' => $openingFloat,
                    'is_cover_shift' => $isCoverShift,
                ],
                ipAddress: $ipAddress,
            );

            return $shift->fresh(['cashier:id,full_name,staff_id', 'device:id,device_name']);
        });

        $shift?->setAttribute('cashier_name', $shift->cashier?->full_name);

        return ['ok' => true, 'shift' => $shift];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, event: PosShiftEvent}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function recordCashMovement(Tenant $tenant, User $actor, PosShift $shift, array $data): array
    {
        if ($shift->status !== 'OPEN') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SHIFT_NOT_OPEN',
                'message' => 'Cash In / Cash Out can only be recorded on an OPEN shift.',
            ];
        }

        if ($shift->is_cover_shift && $shift->cover_shift_expires_at !== null && $shift->cover_shift_expires_at->isPast()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::COVER_SHIFT_EXPIRED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.cover_shift_expired',
                    userMessage: 'Cover Shift 12-hour window has expired. Close Register before continuing.',
                    nextStepActor: 'BRANCH_MANAGER',
                ),
            ];
        }

        $event = PosShiftEvent::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $shift->branch_id,
            'pos_shift_id' => $shift->id,
            'client_generated_uuid' => $data['client_generated_uuid'] ?? Uuid::v7()->toRfc4122(),
            'event_type' => strtoupper((string) $data['event_type']),
            'amount' => number_format((float) $data['amount'], 4, '.', ''),
            'actor_id' => $actor->id,
            'notes' => trim((string) $data['notes']),
            'is_sample_data' => false,
        ]);

        return ['ok' => true, 'event' => $event];
    }
}
