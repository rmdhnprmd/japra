<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Models\PlatformUser;
use App\Services\Auth\TotpService;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

/**
 * Path 3 Authentication: Isolated Super Admin Platform Console (admin.japra.com).
 * Uses pgsql_platform_auth (app_platform_auth, zero tenant access), enforces 100% mandatory 2FA,
 * optional IP allowlist, 15-minute idle timeout, and immutable platform_audit_logs (PRD 12 §3).
 */
final class AuthenticatePlatformUserAction
{
    public function __construct(
        private readonly TotpService $totp,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * Step 1: Verify corporate credentials & optional IP allowlist -> always requires 2FA challenge (no skip).
     *
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function initiateLogin(Request $request, string $email, string $password): array
    {
        $normalizedEmail = strtolower(trim($email));
        $rateKey = 'auth:platform:'.sha1("{$normalizedEmail}|{$request->ip()}");

        if (RateLimiter::tooManyAttempts($rateKey, 5)) {
            return [
                'http_status' => Response::HTTP_TOO_MANY_REQUESTS,
                'body' => [
                    'status' => 'error',
                    'code' => 'RATE_LIMIT_EXCEEDED',
                    'message' => 'Too many failed platform authentication attempts.',
                    'retry_after_seconds' => RateLimiter::availableIn($rateKey),
                ],
            ];
        }

        $platformUser = PlatformUser::on('pgsql_platform_auth')
            ->whereRaw('LOWER(email) = ?', [$normalizedEmail])
            ->first();

        if ($platformUser === null || ! Hash::check($password, (string) $platformUser->password_hash)) {
            RateLimiter::hit($rateKey, 900);

            $this->auditLogger->logPlatformEvent(
                platformUserId: $platformUser?->id,
                action: 'PLATFORM_LOGIN_FAILED',
                auditMetadata: ['email' => $normalizedEmail, 'reason' => 'invalid_credentials'],
                ipAddress: $request->ip(),
            );

            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'Invalid platform credentials.',
                ],
            ];
        }

        if ($platformUser->status !== 'ACTIVE') {
            return [
                'http_status' => Response::HTTP_FORBIDDEN,
                'body' => [
                    'status' => 'error',
                    'code' => 'PLATFORM_ACCOUNT_DEACTIVATED',
                    'message' => 'Platform operator account is deactivated.',
                ],
            ];
        }

        // Optional corporate office / VPN IP allowlist check (PRD 12 §3.1)
        if (is_array($platformUser->allowed_ips) && $platformUser->allowed_ips !== []) {
            if (! in_array((string) $request->ip(), $platformUser->allowed_ips, true)) {
                $this->auditLogger->logPlatformEvent(
                    platformUserId: $platformUser->id,
                    action: 'PLATFORM_IP_BLOCKED',
                    auditMetadata: ['ip' => $request->ip()],
                    ipAddress: $request->ip(),
                );

                return [
                    'http_status' => Response::HTTP_FORBIDDEN,
                    'body' => [
                        'status' => 'error',
                        'code' => 'PLATFORM_IP_NOT_ALLOWED',
                        'message' => 'Access denied from an untrusted IP address.',
                    ],
                ];
            }
        }

        if (! $platformUser->is_mfa_enabled || empty($platformUser->mfa_secret)) {
            return [
                'http_status' => Response::HTTP_FORBIDDEN,
                'body' => [
                    'status' => 'error',
                    'code' => 'MFA_SETUP_REQUIRED',
                    'message' => 'Platform accounts require 100% mandatory 2FA/Passkey provisioning.',
                ],
            ];
        }

        RateLimiter::clear($rateKey);

        $request->session()->put('platform_mfa_pending_user_id', $platformUser->id);

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'platform_mfa_required',
                'challenge' => [
                    'email' => $platformUser->email,
                    'full_name' => $platformUser->full_name,
                    'platform_role' => $platformUser->platform_role,
                    'session_cookie_name' => (string) config('japra.cookies.admin', 'japra_admin_session'),
                    'idle_timeout_minutes' => (int) config('japra.idle_timeout_minutes.platform', 15),
                ],
            ],
        ];
    }

    /**
     * Step 2: Verify mandatory 2FA TOTP or backup recovery code and establish japra_admin_session.
     *
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function verifyMfa(Request $request, string $code, bool $isBackupCode = false): array
    {
        $pendingUserId = $request->session()->get('platform_mfa_pending_user_id');
        if (! is_string($pendingUserId) || $pendingUserId === '') {
            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'PLATFORM_MFA_SESSION_EXPIRED',
                    'message' => 'No pending platform 2FA challenge found. Please sign in again.',
                ],
            ];
        }

        $platformUser = PlatformUser::on('pgsql_platform_auth')->find($pendingUserId);
        if ($platformUser === null || $platformUser->status !== 'ACTIVE') {
            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'PLATFORM_UNAUTHENTICATED',
                    'message' => 'Platform operator account not available.',
                ],
            ];
        }

        $verified = false;
        if ($isBackupCode && is_array($platformUser->mfa_recovery_codes)) {
            $remaining = $this->totp->consumeRecoveryCode($platformUser->mfa_recovery_codes, $code);
            $verified = $remaining !== null;
        } elseif (is_string($platformUser->mfa_secret) && $platformUser->mfa_secret !== '') {
            $verified = $this->totp->verifyCode($platformUser->mfa_secret, $code);
        }

        if (! $verified) {
            $this->auditLogger->logPlatformEvent(
                platformUserId: $platformUser->id,
                action: 'PLATFORM_MFA_FAILED',
                auditMetadata: ['is_backup_code' => $isBackupCode],
                ipAddress: $request->ip(),
            );

            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_MFA_CODE',
                    'message' => 'Invalid 2FA verification code.',
                ],
            ];
        }

        $request->session()->regenerate();
        $request->session()->forget('platform_mfa_pending_user_id');
        $request->session()->put('platform_user_id', $platformUser->id);
        $request->session()->put('platform_mfa_verified_at', now()->toIso8601String());
        $request->session()->put('platform_last_activity_at', now()->toIso8601String());

        $this->auditLogger->logPlatformEvent(
            platformUserId: $platformUser->id,
            action: 'PLATFORM_LOGIN_SUCCESS',
            auditMetadata: ['platform_role' => $platformUser->platform_role],
            ipAddress: $request->ip(),
        );

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'authenticated',
                'platform_user' => [
                    'id' => $platformUser->id,
                    'full_name' => $platformUser->full_name,
                    'email' => $platformUser->email,
                    'platform_role' => $platformUser->platform_role,
                ],
                'routing' => [
                    'destination_path' => '/platform',
                    'session_cookie_name' => (string) config('japra.cookies.admin', 'japra_admin_session'),
                    'idle_timeout_minutes' => (int) config('japra.idle_timeout_minutes.platform', 15),
                ],
            ],
        ];
    }
}

