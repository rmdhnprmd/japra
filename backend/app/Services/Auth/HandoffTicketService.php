<?php

declare(strict_types=1);

namespace App\Services\Auth;

use Illuminate\Support\Facades\Cache;
use Symfony\Component\Uid\Uuid;

/**
 * Issues and atomically consumes 60-second single-use handoff tickets for cross-subdomain transitions
 * (japra.com/signup -> app.japra.com/onboarding and app.japra.com -> pos.japra.com/pos/register).
 */
final class HandoffTicketService
{
    /**
     * @param  array<string, mixed>  $payload
     */
    public function issue(string $purpose, array $payload): string
    {
        $code = 'hf_'.str_replace('-', '', Uuid::v7()->toRfc4122());
        $ttl = (int) config('japra.handoff_ttl_seconds', 60);

        Cache::put($this->cacheKey($code), [
            'purpose' => $purpose,
            'payload' => $payload,
            'issued_at' => now()->toIso8601String(),
        ], now()->addSeconds($ttl));

        return $code;
    }

    /**
     * Atomically retrieves and deletes the handoff ticket so it can never be replayed.
     *
     * @return array<string, mixed>|null
     */
    public function consume(string $code, string $expectedPurpose): ?array
    {
        $record = Cache::pull($this->cacheKey($code));

        if (! is_array($record) || ($record['purpose'] ?? null) !== $expectedPurpose) {
            return null;
        }

        $payload = $record['payload'] ?? null;

        return is_array($payload) ? $payload : null;
    }

    private function cacheKey(string $code): string
    {
        return "auth_handoff:{$code}";
    }
}

