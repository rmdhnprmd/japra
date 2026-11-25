<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\PlatformUser;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Authenticates internal platform operators strictly via pgsql_platform_auth (app_platform_auth),
 * enforcing mandatory 2FA and 15-minute idle timeout (Tech 04 §2, Tech 06 §2.1, PRD 12 §3.1).
 */
class AuthenticatePlatform
{
    public function handle(Request $request, Closure $next): Response
    {
        $platformUser = $this->resolveFromSession($request) ?? $this->resolveFromBearerToken($request);

        if ($platformUser === null) {
            return response()->json([
                'error' => 'PLATFORM_UNAUTHENTICATED',
                'message' => 'Platform Super Admin authentication is required.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if ($platformUser->status !== 'ACTIVE') {
            return response()->json([
                'error' => 'PLATFORM_ACCOUNT_DEACTIVATED',
                'message' => 'This platform account has been deactivated.',
            ], Response::HTTP_FORBIDDEN);
        }

        if (! $platformUser->is_mfa_enabled) {
            return response()->json([
                'error' => 'MFA_SETUP_REQUIRED',
                'message' => 'Platform accounts must have mandatory 2FA/Passkey enabled.',
            ], Response::HTTP_FORBIDDEN);
        }

        // Enforce 15-minute idle timeout on session-authenticated platform requests
        if ($request->hasSession() && $request->session()->has('platform_user_id')) {
            $mfaVerifiedAt = $request->session()->get('platform_mfa_verified_at');
            if ($mfaVerifiedAt === null) {
                return response()->json([
                    'error' => 'PLATFORM_MFA_REQUIRED',
                    'message' => 'Platform 2FA verification is required to continue.',
                ], Response::HTTP_UNAUTHORIZED);
            }

            $lastActivity = $request->session()->get('platform_last_activity_at');
            $idleLimitMinutes = (int) config('japra.idle_timeout_minutes.platform', 15);

            if ($lastActivity !== null && Carbon::parse((string) $lastActivity)->addMinutes($idleLimitMinutes)->isPast()) {
                $request->session()->forget('platform_mfa_verified_at');

                return response()->json([
                    'error' => 'PLATFORM_SESSION_LOCKED',
                    'message' => 'Platform session locked after 15 minutes of inactivity. Please re-verify 2FA.',
                ], Response::HTTP_UNAUTHORIZED);
            }

            $request->session()->put('platform_last_activity_at', now()->toIso8601String());
        }

        $request->attributes->set('platform_user', $platformUser);
        $request->setUserResolver(static fn (): PlatformUser => $platformUser);

        return $next($request);
    }

    private function resolveFromSession(Request $request): ?PlatformUser
    {
        if (! $request->hasSession()) {
            return null;
        }

        $platformUserId = $request->session()->get('platform_user_id');
        if (! is_string($platformUserId) || $platformUserId === '') {
            return null;
        }

        return PlatformUser::on('pgsql_platform_auth')->find($platformUserId);
    }

    private function resolveFromBearerToken(Request $request): ?PlatformUser
    {
        $bearer = $request->bearerToken();
        if ($bearer === null || $bearer === '') {
            return null;
        }

        $tokenHash = hash('sha256', $bearer);
        $record = DB::connection('pgsql_platform_auth')
            ->table('platform_personal_access_tokens')
            ->where('token', $tokenHash)
            ->first();

        if ($record === null) {
            return null;
        }

        if ($record->expires_at !== null && Carbon::parse((string) $record->expires_at)->isPast()) {
            return null;
        }

        DB::connection('pgsql_platform_auth')
            ->table('platform_personal_access_tokens')
            ->where('id', $record->id)
            ->update(['last_used_at' => now()]);

        return PlatformUser::on('pgsql_platform_auth')->find((string) $record->platform_user_id);
    }
}

