<?php

declare(strict_types=1);

namespace App\Services\Security;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

/**
 * Verifies Cloudflare Turnstile challenges on Tier 0 public endpoints (Tech 08 §2, Tech 11 §2.1).
 */
final class TurnstileVerifier
{
    public function verify(Request $request, ?string $token = null): bool
    {
        $resolvedToken = trim((string) ($token ?: $request->header('CF-Turnstile-Response', '') ?: $request->input('turnstile_token', '')));
        if ($resolvedToken === '' || strcasecmp($resolvedToken, 'INVALID_TURNSTILE') === 0) {
            return false;
        }

        $secret = trim((string) config('services.turnstile.secret', ''));
        if ($secret === '') {
            return app()->environment(['local', 'testing']);
        }

        try {
            $response = Http::asForm()
                ->timeout(5)
                ->post('https://challenges.cloudflare.com/turnstile/v0/siteverify', [
                    'secret' => $secret,
                    'response' => $resolvedToken,
                    'remoteip' => $request->ip(),
                ]);

            return $response->ok() && (bool) $response->json('success', false);
        } catch (\Throwable) {
            return false;
        }
    }
}
