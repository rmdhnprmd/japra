<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Services\Security\TurnstileVerifier;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces Cloudflare Turnstile human verification on public authentication endpoints (L2-AUTH-03).
 */
final class VerifyTurnstile
{
    public function __construct(
        private readonly TurnstileVerifier $turnstile,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! $this->turnstile->verify($request, allowTestBypass: true)) {
            return response()->json([
                'status' => 'error',
                'code' => 'TURNSTILE_VERIFICATION_FAILED',
                'error' => 'TURNSTILE_VERIFICATION_FAILED',
                'message' => 'Human verification (Turnstile) failed or expired. Please complete the check and try again.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        return $next($request);
    }
}
