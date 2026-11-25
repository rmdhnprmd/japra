<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Security\PinSecurityService;
use App\Services\Sod\SodRuleEngine;
use Symfony\Component\HttpFoundation\Response;

/**
 * Validates the Light-profile Single-Owner Override requirements for self-approvals
 * (PRD 06 §6.9 & PRD 16 §2.1): verified Auditor Email + 2FA + Hard Cap + Online PIN + written reason.
 */
final class SingleOwnerOverrideValidator
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly PinSecurityService $pinSecurity,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     * @return array{ok: true, override_reason: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function validate(
        Tenant $tenant,
        User $actor,
        ApprovalItem $item,
        bool $isTa,
        float $amount,
        float $hardCap,
        array $input,
    ): array {
        $canSingleOwnerOverride = $isTa
            && $tenant->sod_profile === 'LIGHT'
            && ($tenant->single_owner_override_enabled || $item->requires_single_owner_override);

        if (! $canSingleOwnerOverride) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($item->maker_user_id, $actor->id),
            ];
        }

        if ($tenant->auditor_email === null || $tenant->auditor_email_status !== 'VERIFIED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->singleOwnerOverrideAuditorMissing(),
            ];
        }

        $mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, 'Single-Owner Override');
        if ($mfaBlock !== null) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $mfaBlock];
        }

        if ($amount > $hardCap) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->hardCapExceeded($amount, $hardCap),
            ];
        }

        $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, (string) ($input['online_pin'] ?? ''));
        if (! $pinCheck['ok']) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => (string) ($pinCheck['code'] ?? 'INVALID_ONLINE_PIN'),
                'message' => (string) ($pinCheck['message'] ?? 'Valid 6-8 digit Tenant Admin Online PIN is required for Single-Owner Override.'),
            ];
        }

        $overrideReason = trim((string) ($input['override_reason'] ?? $input['decision_notes'] ?? ''));
        if (mb_strlen($overrideReason) < 10) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'OVERRIDE_REASON_REQUIRED',
                'message' => 'A written reason (minimum 10 characters) is required for Single-Owner Override.',
            ];
        }

        return ['ok' => true, 'override_reason' => $overrideReason];
    }
}

