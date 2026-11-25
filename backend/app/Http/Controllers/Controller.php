<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Data\StructuredBlockPayload;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

abstract class Controller
{
    protected function actor(Request $request): User
    {
        /** @var User $actor */
        $actor = $request->user();

        return $actor;
    }

    /**
     * Resolves the authenticated User and their Tenant record.
     *
     * @return array{0: User, 1: Tenant}
     */
    protected function resolveTenant(Request $request): array
    {
        $actor = $this->actor($request);
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        return [$actor, $tenant];
    }

    /**
     * Converts a failed guard or action result into a canonical JSON or StructuredBlockPayload response.
     *
     * @param  array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}  $result
     */
    protected function respondFailure(
        array $result,
        Request $request,
        ?User $actor = null,
        ?string $targetType = null,
        ?string $targetId = null,
    ): JsonResponse {
        if (isset($result['block']) && $result['block'] instanceof StructuredBlockPayload) {
            return app(SodRuleEngine::class)->blockResponse(
                payload: $result['block'],
                httpStatus: $result['status'],
                actor: $actor,
                targetType: $targetType,
                targetId: $targetId,
                ipAddress: $request->ip(),
            );
        }

        return response()->json([
            'error' => $result['error'] ?? 'OPERATION_FAILED',
            'message' => $result['message'] ?? 'The requested operation could not be completed.',
        ], $result['status']);
    }
}
