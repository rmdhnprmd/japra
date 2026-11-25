<?php

declare(strict_types=1);

namespace App\Services\Sod;

use App\Models\Tenant;
use App\Models\User;
use App\Services\Security\PinSecurityService;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Reusable high-risk governance gate enforcing 2FA + outside 24h PIN cooling
 * + optional verified Auditor Email + Tenant Admin Online PIN (PRD 16 §2.1-2.2).
 */
final class HighRiskActionGate
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly PinSecurityService $pinSecurity,
    ) {}

    public function verify(
        Tenant $tenant,
        User $actor,
        string $actionName,
        string $onlinePin,
        string $targetType,
        ?string $targetId = null,
        ?string $ipAddress = null,
        bool $requireAuditorEmail = true,
        ?string $pinFallbackMessage = null,
    ): ?JsonResponse {
        $mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, $actionName);
        if ($mfaBlock !== null) {
            return $this->sodEngine->blockResponse($mfaBlock, Response::HTTP_FORBIDDEN, $actor, $targetType, $targetId, $ipAddress);
        }

        $coolingBlock = $this->sodEngine->pinCoolingGuard($tenant, $actionName);
        if ($coolingBlock !== null) {
            return $this->sodEngine->blockResponse($coolingBlock, Response::HTTP_FORBIDDEN, $actor, $targetType, $targetId, $ipAddress);
        }

        if ($requireAuditorEmail) {
            $auditorBlock = $this->sodEngine->auditorEmailGuard($tenant, $actionName);
            if ($auditorBlock !== null) {
                return $this->sodEngine->blockResponse($auditorBlock, Response::HTTP_FORBIDDEN, $actor, $targetType, $targetId, $ipAddress);
            }
        }

        $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, $onlinePin);
        if (! $pinCheck['ok']) {
            return response()->json([
                'error' => $pinCheck['code'] ?? 'INVALID_ONLINE_PIN',
                'message' => $pinCheck['message'] ?? ($pinFallbackMessage ?? "Valid Tenant Admin Online PIN is required for {$actionName}."),
                'remaining_attempts' => $pinCheck['remaining_attempts'] ?? null,
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        return null;
    }
}

