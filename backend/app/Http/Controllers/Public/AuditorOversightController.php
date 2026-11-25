<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Actions\Hr\AuditorOversightAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Hr\AuditorOversightDecisionRequest;
use App\Services\Security\TurnstileVerifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Tier 0 Unauthenticated Public Endpoint for Solo-Admin Strict Owner Payroll
 * External Auditor Oversight (PRD 05 §6.7.4, Tech 08 §2, Tech 11 §2.1).
 */
class AuditorOversightController extends Controller
{
    public function __construct(
        private readonly AuditorOversightAction $oversightAction,
        private readonly TurnstileVerifier $turnstile,
    ) {}

    public function show(string $token): JsonResponse
    {
        $result = $this->oversightAction->show($token);
        if (! $result['ok']) {
            return response()->json([
                'error' => $result['error'],
                'message' => $result['message'],
            ], $result['status']);
        }

        return response()->json([
            'data' => $result['body'],
        ]);
    }

    public function decide(AuditorOversightDecisionRequest $request, string $token): JsonResponse
    {
        $validated = $request->validated();

        if (! $this->turnstile->verify($request, isset($validated['turnstile_token']) ? (string) $validated['turnstile_token'] : null)) {
            return response()->json([
                'error' => 'TURNSTILE_VERIFICATION_FAILED',
                'message' => 'Human verification (Turnstile) is required before submitting an auditor oversight decision.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $result = $this->oversightAction->decide(
            rawToken: $token,
            decision: (string) $validated['decision'],
            reason: isset($validated['reason']) ? (string) $validated['reason'] : null,
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            return response()->json([
                'error' => $result['error'],
                'message' => $result['message'],
            ], $result['status']);
        }

        return response()->json([
            'data' => $result['body'],
        ]);
    }
}
