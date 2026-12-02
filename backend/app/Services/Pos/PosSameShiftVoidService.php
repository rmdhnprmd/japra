<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\Branch;
use App\Models\PosOrder;
use App\Models\PosShift;
use App\Models\PosVoid;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Same-Shift POS Void (BM 6-digit PIN + offline/shift quota + immutable pos_voids + reversal GL).
 */
final class PosSameShiftVoidService
{
    public function __construct(
        private readonly PosManagerPinAuthorizer $pinAuthorizer,
        private readonly PosVoidAccountingService $voidAccounting,
        private readonly SodRuleEngine $sodEngine,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, void: PosVoid}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function voidOrder(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosOrder $order,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($order->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $order->branch_id)];
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $order, $data, $ipAddress): array {
            DB::statement("SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)", ["pos_order:{$order->id}"]);

            $lockedOrder = PosOrder::query()
                ->where('tenant_id', $tenant->id)
                ->with('lines')
                ->findOrFail($order->id);

            if (PosVoid::query()->where('tenant_id', $tenant->id)->where('pos_order_id', $lockedOrder->id)->exists()) {
                return ['ok' => false, 'status' => Response::HTTP_CONFLICT, 'error' => 'ORDER_ALREADY_VOIDED', 'message' => "Receipt {$lockedOrder->receipt_number} has already been voided."];
            }

            $shift = PosShift::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($lockedOrder->pos_shift_id);
            if (! $shift instanceof PosShift || $shift->status !== 'OPEN') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'SHIFT_CLOSED_USE_CROSS_SHIFT_REFUND',
                    'message' => 'Same-Shift Void is only allowed while the order shift is OPEN. Use Cross-Shift Refund instead.',
                ];
            }

            $pin = trim((string) ($data['manager_pin'] ?? ''));
            $authorizer = $this->pinAuthorizer->resolve($tenant->id, $branch->id, $pin, $data['authorizer_user_id'] ?? null);
            if (! $authorizer instanceof User) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_MANAGER_PIN',
                    'message' => 'Valid 6-digit Branch Manager POS PIN is required to authorize Same-Shift Void.',
                ];
            }

            // PRD 17 §6.3: Manager cannot self-authorize void on their own Cover Shift receipt
            if ($shift->is_cover_shift && $lockedOrder->cashier_user_id === $authorizer->id && ! $authorizer->isTenantAdmin()) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->sodEngine->selfApprovalGuard((string) $lockedOrder->cashier_user_id, $authorizer->id),
                ];
            }

            if ((bool) ($data['is_offline_void'] ?? false)) {
                $existingVoidsCount = PosVoid::query()->where('tenant_id', $tenant->id)->where('pos_shift_id', $shift->id)->count();
                $existingVoidsAmount = (float) PosVoid::query()->where('tenant_id', $tenant->id)->where('pos_shift_id', $shift->id)->sum('voided_amount');

                if (
                    $existingVoidsCount >= PosDeviceAuthService::OFFLINE_VOID_MAX_ITEMS_PER_SHIFT
                    || ($existingVoidsAmount + (float) $lockedOrder->total_amount) > PosDeviceAuthService::OFFLINE_VOID_MAX_AMOUNT_PER_SHIFT
                ) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => new StructuredBlockPayload(
                            ruleCode: RuleCode::POS_OFFLINE_QUOTA_EXCEEDED,
                            responseCategory: RuleCode::POS_OFFLINE_QUOTA_EXCEEDED->category(),
                            i18nKey: 'pos.offline.quota_exceeded',
                            userMessage: 'Offline void quota exceeded (max 3 items / Rp 200.000 per shift).',
                            nextStepActor: 'BRANCH_MANAGER',
                        ),
                    ];
                }
            }

            $je = $this->voidAccounting->restockAndPostJournal($tenant, $branch, $authorizer, $lockedOrder);

            $void = PosVoid::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shift->id,
                'pos_order_id' => $lockedOrder->id,
                'client_generated_uuid' => $data['client_generated_uuid'] ?? null,
                'void_number' => $this->numberGenerator->next($tenant->id, 'pos_voids', 'void_number', 'VOD'),
                'voided_amount' => $lockedOrder->total_amount,
                'tax_reversal_amount' => $lockedOrder->tax_amount,
                'reason' => trim((string) $data['reason']),
                'requested_by_user_id' => $actor->id,
                'authorized_by_user_id' => $authorizer->id,
                'used_offline_pin' => false,
                'was_revoked_pin' => false,
                'reversal_journal_entry_id' => $je->id,
                'voided_at' => now(),
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $authorizer->id,
                eventType: 'POS_ORDER_VOIDED',
                targetType: 'pos_void',
                targetId: $void->id,
                auditMetadata: [
                    'pos_order_id' => $lockedOrder->id,
                    'receipt_number' => $lockedOrder->receipt_number,
                    'voided_amount' => (float) $lockedOrder->total_amount,
                    'requested_by' => $actor->id,
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'void' => $void];
        });
    }
}
