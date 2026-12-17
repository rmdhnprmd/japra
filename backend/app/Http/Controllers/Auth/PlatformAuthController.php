<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Actions\Auth\AuthenticatePlatformUserAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class PlatformAuthController extends Controller
{
    public function __construct(
        private readonly AuthenticatePlatformUserAction $platformAuth,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'min:8', 'max:128'],
        ]);

        $result = $this->platformAuth->initiateLogin(
            request: $request,
            email: $validated['email'],
            password: $validated['password'],
        );

        if ($result['http_status'] >= 400) {
            Log::warning('platform_auth.login_failed', [
                'http_status' => $result['http_status'],
                'code' => $result['body']['code'] ?? null,
            ]);
        } else {
            Log::info('platform_auth.login_succeeded', [
                'http_status' => $result['http_status'],
                'auth_status' => $result['body']['status'] ?? 'unknown',
            ]);
        }

        return response()->json($result['body'], $result['http_status']);
    }

    public function verifyMfa(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'min:6', 'max:32'],
            'is_backup_code' => ['sometimes', 'boolean'],
        ]);

        $result = $this->platformAuth->verifyMfa(
            request: $request,
            code: $validated['code'],
            isBackupCode: (bool) ($validated['is_backup_code'] ?? false),
        );

        if ($result['http_status'] >= 400) {
            Log::warning('platform_auth.mfa_verify_failed', [
                'http_status' => $result['http_status'],
                'code' => $result['body']['code'] ?? null,
            ]);
        } else {
            Log::info('platform_auth.mfa_verified', [
                'http_status' => $result['http_status'],
            ]);
        }

        return response()->json($result['body'], $result['http_status']);
    }

    public function activateMfa(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'size:6'],
        ]);

        $result = $this->platformAuth->activateMfa(
            request: $request,
            code: $validated['code'],
        );

        return response()->json($result['body'], $result['http_status']);
    }

    public function regenerateRecoveryCodes(Request $request): JsonResponse
    {
        /** @var PlatformUser $platformUser */
        $platformUser = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'current_password' => ['required', 'string', 'min:8', 'max:128'],
            'code' => ['required', 'string', 'size:6'],
        ]);

        $result = $this->platformAuth->regenerateRecoveryCodes(
            request: $request,
            platformUser: $platformUser,
            currentPassword: $validated['current_password'],
            totpCode: $validated['code'],
        );

        return response()->json($result['body'], $result['http_status']);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var PlatformUser $platformUser */
        $platformUser = $request->attributes->get('platform_user');

        return response()->json([
            'platform_user' => [
                'id' => $platformUser->id,
                'full_name' => $platformUser->full_name,
                'email' => $platformUser->email,
                'platform_role' => $platformUser->platform_role,
                'is_mfa_enabled' => $platformUser->is_mfa_enabled,
                'remaining_recovery_codes' => is_array($platformUser->mfa_recovery_codes)
                    ? count($platformUser->mfa_recovery_codes)
                    : 0,
            ],
            'session_cookie_name' => (string) config('japra.cookies.admin', 'japra_admin_session'),
            'idle_timeout_minutes' => (int) config('japra.idle_timeout_minutes.platform', 15),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $platformUser = $request->attributes->get('platform_user');
        if ($platformUser instanceof PlatformUser) {
            $this->auditLogger->logPlatformEvent(
                platformUserId: $platformUser->id,
                action: 'PLATFORM_LOGOUT',
                ipAddress: $request->ip(),
            );
        }

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json(['status' => 'logged_out']);
    }
}
