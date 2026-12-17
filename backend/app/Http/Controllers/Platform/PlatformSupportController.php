<?php

declare(strict_types=1);

namespace App\Http\Controllers\Platform;

use App\Actions\Platform\ManagePlatformSupportAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PlatformSupportController extends Controller
{
    public function __construct(
        private readonly ManagePlatformSupportAction $supportAction,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return response()->json([
            'support_sessions' => $this->supportAction->listSessions(
                status: $request->query('status') !== null ? (string) $request->query('status') : null,
            ),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'tenant_id' => ['required', 'uuid'],
            'reason' => ['required', 'string', 'min:10', 'max:1000'],
            'requested_duration_minutes' => ['nullable', 'integer', 'min:15', 'max:60'],
        ]);

        return response()->json([
            'support_session' => $this->supportAction->requestSession(
                actor: $actor,
                tenantId: (string) $validated['tenant_id'],
                reason: (string) $validated['reason'],
                ipAddress: $request->ip(),
                requestedDurationMinutes: (int) ($validated['requested_duration_minutes'] ?? 60),
            ),
        ], Response::HTTP_CREATED);
    }

    public function issueHandoff(Request $request, string $sessionId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $result = $this->supportAction->issueHandoff($actor, $sessionId, $request->ip());
        if (! $result['ok']) {
            return response()->json([
                'error' => $result['error'] ?? 'HANDOFF_FAILED',
                'message' => $result['message'] ?? 'Unable to issue support handoff.',
            ], $result['status'] ?? Response::HTTP_CONFLICT);
        }

        return response()->json(['handoff' => $result['handoff']]);
    }

    public function revoke(Request $request, string $sessionId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $result = $this->supportAction->revokeSession($actor, $sessionId, $request->ip());
        if (! $result['ok']) {
            return response()->json([
                'error' => $result['error'] ?? 'REVOKE_FAILED',
                'message' => $result['message'] ?? 'Unable to revoke support session.',
            ], $result['status'] ?? Response::HTTP_NOT_FOUND);
        }

        return response()->json(['status' => 'REVOKED']);
    }
}
