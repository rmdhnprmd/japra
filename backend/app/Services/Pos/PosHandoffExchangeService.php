<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\SecurityErrorCode;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\HandoffTicketService;
use App\Services\Auth\TenantSessionService;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles POS cross-subdomain handoff exchange (`POST /api/pos/auth/exchange-handoff`).
 */
final class PosHandoffExchangeService
{
    public function __construct(
        private readonly HandoffTicketService $handoffTickets,
        private readonly TenantSessionService $tenantSession,
        private readonly PosDeviceAuthService $deviceAuth,
    ) {}

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, status: int, body: array<string, mixed>}
     */
    public function exchangeHandoff(Request $request, string $handoffCode): array
    {
        $payload = $this->handoffTickets->consume($handoffCode, 'pos_handoff');
        if ($payload === null || ! isset($payload['tenant_id'], $payload['user_id'])) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_OR_EXPIRED_HANDOFF',
                    'message' => 'POS handoff ticket is invalid, expired, or has already been used.',
                ],
            ];
        }

        [$user, $tenant] = $this->tenantSession->loadTenantUser(
            (string) $payload['tenant_id'],
            (string) $payload['user_id'],
        );

        if (! $user instanceof User || ! $tenant instanceof Tenant) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_OR_EXPIRED_HANDOFF',
                    'message' => 'POS account could not be resolved.',
                ],
            ];
        }

        $user->loadMissing('roles');
        $explicitDeviceId = $request->input('device_id') ? (string) $request->input('device_id') : null;
        $requestedSandbox = (bool) $request->boolean('sandbox_preview', false);

        return $this->tenantSession->runAsTenant($tenant->id, function () use ($request, $user, $tenant, $explicitDeviceId, $requestedSandbox): array {
            $device = null;

            if ($explicitDeviceId !== null || $request->hasHeader('X-POS-Device-Id')) {
                $devAuth = $this->deviceAuth->authorizeDevice($tenant, $user, $request, $explicitDeviceId);
                if (! $devAuth['ok']) {
                    return [
                        'ok' => false,
                        'status' => $devAuth['status'],
                        'body' => isset($devAuth['block']) ? $devAuth['block']->toArray() : [
                            'error' => $devAuth['error'] ?? 'POS_DEVICE_ERROR',
                            'message' => $devAuth['message'] ?? 'Device authorization failed.',
                        ],
                    ];
                }
                $device = $devAuth['device'];
            } elseif ($requestedSandbox && $tenant->status === 'TRIAL') {
                $branchId = $user->branch_id ?? Branch::query()->where('tenant_id', $tenant->id)->value('id');
                $device = PosDevice::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branchId)
                    ->where('is_sandbox', true)
                    ->where('status', 'ACTIVE')
                    ->first();
            }

            if (! $device instanceof PosDevice) {
                $block = new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::POS_DEVICE_NOT_REGISTERED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.pos_device_not_registered',
                    userMessage: 'This browser is not paired as a registered POS terminal yet.',
                    nextStepActor: 'BRANCH_MANAGER',
                );

                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'body' => $block->toArray()];
            }

            $this->tenantSession->establishSession($request, $user, $tenant);

            $device->forceFill([
                'active_cashier_user_id' => $user->id,
                'token_expires_at' => now()->addDays(PosDeviceAuthService::DEVICE_TOKEN_TTL_DAYS),
            ])->save();

            $sanctumToken = $user->createToken(
                "pos-device:{$device->id}",
                ['pos:operate', "pos:device:{$device->id}"],
                now()->addDays(PosDeviceAuthService::DEVICE_TOKEN_TTL_DAYS),
            )->plainTextToken;

            return [
                'ok' => true,
                'body' => [
                    'status' => 'pos_authenticated',
                    'device_id' => $device->id,
                    'device_name' => $device->device_name,
                    'is_sandbox' => $device->is_sandbox,
                    'token_expires_at' => $device->token_expires_at?->toIso8601String(),
                    'device_bearer_token' => $sanctumToken,
                    'device_token' => $sanctumToken,
                    'user' => [
                        'id' => $user->id,
                        'full_name' => $user->full_name,
                        'staff_id' => $user->staff_id,
                        'roles' => $user->roleCodes(),
                        'is_tenant_admin' => $user->isTenantAdmin(),
                        'is_pure_cashier' => $user->isPureCashier(),
                        'branch_id' => $device->branch_id,
                    ],
                ],
            ];
        });
    }
}
