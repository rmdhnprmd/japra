<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Actions\Auth\AuthenticatePlatformUserAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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

