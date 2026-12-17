<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Models\PlatformUser;
use App\Services\Auth\TotpService;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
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
            RateLimiter::clear($rateKey);

            $secret = $this->totp->generateSecret();
            $recoveryCodes = $this->totp->generateRecoveryCodes();
            $otpAuthUri = $this->totp->buildOtpAuthUri($secret, (string) $platformUser->email, 'JapraERP Platform');

            $request->session()->forget('platform_mfa_pending_user_id');
            $request->session()->put('platform_mfa_setup_pending', [
                'user_id' => $platformUser->id,
                'secret' => $secret,
                'recovery_codes' => $recoveryCodes,
                'issued_at' => now()->toIso8601String(),
            ]);

            $this->auditLogger->logPlatformEvent(
                platformUserId: $platformUser->id,
                action: 'PLATFORM_MFA_SETUP_INITIATED',
                ipAddress: $request->ip(),
            );

            return [
                'http_status' => Response::HTTP_OK,
                'body' => [
                    'status' => 'platform_mfa_setup_required',
                    'setup' => [
                        'email' => $platformUser->email,
                        'full_name' => $platformUser->full_name,
                        'platform_role' => $platformUser->platform_role,
                        'totp_secret' => $secret,
                        'otpauth_uri' => $otpAuthUri,
                        'issuer_account' => "JapraERP Platform:{$platformUser->email}",
                        'recovery_codes' => $recoveryCodes,
                        'session_cookie_name' => (string) config('japra.cookies.admin', 'japra_admin_session'),
                        'idle_timeout_minutes' => (int) config('japra.idle_timeout_minutes.platform', 15),
                    ],
                ],
            ];
        }

        RateLimiter::clear($rateKey);

        $request->session()->forget('platform_mfa_setup_pending');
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
     * Step 2a (First-Login Enrollment): Verify initial TOTP code, persist MFA secret + hashed recovery codes, and establish session.
     *
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function activateMfa(Request $request, string $code): array
    {
        $pending = $request->session()->get('platform_mfa_setup_pending');
        if (
            ! is_array($pending)
            || ! isset($pending['user_id'], $pending['secret'], $pending['recovery_codes'], $pending['issued_at'])
            || ! is_string($pending['user_id'])
            || ! is_string($pending['secret'])
            || ! is_array($pending['recovery_codes'])
            || Carbon::parse((string) $pending['issued_at'])->addMinutes(15)->isPast()
        ) {
            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'PLATFORM_MFA_SETUP_SESSION_EXPIRED',
                    'message' => '2FA setup session has expired. Please sign in again.',
                ],
            ];
        }

        if (! $this->totp->verifyCode($pending['secret'], $code)) {
            $this->auditLogger->logPlatformEvent(
                platformUserId: $pending['user_id'],
                action: 'PLATFORM_MFA_SETUP_FAILED',
                ipAddress: $request->ip(),
            );

            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_MFA_CODE',
                    'message' => 'Verification code does not match your authenticator secret.',
                ],
            ];
        }

        $hashedCodes = $this->totp->hashRecoveryCodes($pending['recovery_codes']);

        /** @var array{status: string, platform_user?: PlatformUser} $outcome */
        $outcome = DB::connection('pgsql_platform_auth')->transaction(static function () use ($pending, $hashedCodes): array {
            $lockedUser = PlatformUser::on('pgsql_platform_auth')
                ->where('id', $pending['user_id'])
                ->lockForUpdate()
                ->first();

            if ($lockedUser === null || $lockedUser->status !== 'ACTIVE') {
                return ['status' => 'unauthenticated'];
            }

            if ($lockedUser->is_mfa_enabled && ! empty($lockedUser->mfa_secret)) {
                return ['status' => 'already_enabled'];
            }

            DB::connection('pgsql_platform_auth')
                ->table('platform_users')
                ->where('id', $lockedUser->id)
                ->update([
                    'is_mfa_enabled' => true,
                    'mfa_secret' => $pending['secret'],
                    'mfa_recovery_codes' => json_encode($hashedCodes, JSON_THROW_ON_ERROR),
                    'updated_at' => now(),
                ]);

            $lockedUser->is_mfa_enabled = true;
            $lockedUser->mfa_secret = $pending['secret'];
            $lockedUser->mfa_recovery_codes = $hashedCodes;

            return ['status' => 'activated', 'platform_user' => $lockedUser];
        });

        if ($outcome['status'] === 'unauthenticated') {
            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'PLATFORM_UNAUTHENTICATED',
                    'message' => 'Platform operator account not available.',
                ],
            ];
        }

        if ($outcome['status'] === 'already_enabled') {
            return [
                'http_status' => Response::HTTP_CONFLICT,
                'body' => [
                    'status' => 'error',
                    'code' => 'MFA_ALREADY_ENABLED',
                    'message' => '2FA is already active on this platform account.',
                ],
            ];
        }

        /** @var PlatformUser $platformUser */
        $platformUser = $outcome['platform_user'];

        $this->establishPlatformSession($request, $platformUser);
        $request->session()->forget('platform_mfa_setup_pending');

        $this->auditLogger->logPlatformEvent(
            platformUserId: $platformUser->id,
            action: 'PLATFORM_MFA_ACTIVATED',
            auditMetadata: ['platform_role' => $platformUser->platform_role],
            ipAddress: $request->ip(),
        );
        $this->auditLogger->logPlatformEvent(
            platformUserId: $platformUser->id,
            action: 'PLATFORM_LOGIN_SUCCESS',
            auditMetadata: ['platform_role' => $platformUser->platform_role, 'mfa_onboarding' => true],
            ipAddress: $request->ip(),
        );

        return $this->authenticatedResponse($platformUser);
    }

    /**
     * Step 2b: Verify mandatory 2FA TOTP or backup recovery code and establish japra_admin_session.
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

        /** @var array{status: string, platform_user?: PlatformUser, remaining_recovery_codes?: ?int} $outcome */
        $outcome = DB::connection('pgsql_platform_auth')->transaction(function () use ($pendingUserId, $code, $isBackupCode): array {
            $platformUser = PlatformUser::on('pgsql_platform_auth')
                ->where('id', $pendingUserId)
                ->lockForUpdate()
                ->first();

            if ($platformUser === null || $platformUser->status !== 'ACTIVE') {
                return ['status' => 'unauthenticated'];
            }

            $verified = false;
            $remainingCount = null;

            if ($isBackupCode && is_array($platformUser->mfa_recovery_codes)) {
                $remaining = $this->totp->consumeRecoveryCode($platformUser->mfa_recovery_codes, $code);
                if ($remaining !== null) {
                    $verified = true;
                    $remainingCount = count($remaining);

                    DB::connection('pgsql_platform_auth')
                        ->table('platform_users')
                        ->where('id', $platformUser->id)
                        ->update([
                            'mfa_recovery_codes' => json_encode($remaining, JSON_THROW_ON_ERROR),
                            'updated_at' => now(),
                        ]);
                }
            } elseif (! $isBackupCode && is_string($platformUser->mfa_secret) && $platformUser->mfa_secret !== '') {
                $verified = $this->totp->verifyCode($platformUser->mfa_secret, $code);
            }

            if (! $verified) {
                return ['status' => 'invalid_code', 'platform_user' => $platformUser];
            }

            return [
                'status' => 'verified',
                'platform_user' => $platformUser,
                'remaining_recovery_codes' => $remainingCount,
            ];
        });

        if ($outcome['status'] === 'unauthenticated') {
            return [
                'http_status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'PLATFORM_UNAUTHENTICATED',
                    'message' => 'Platform operator account not available.',
                ],
            ];
        }

        /** @var PlatformUser $platformUser */
        $platformUser = $outcome['platform_user'];

        if ($outcome['status'] === 'invalid_code') {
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

        $this->establishPlatformSession($request, $platformUser);
        $request->session()->forget('platform_mfa_pending_user_id');

        $remainingRecoveryCodes = $outcome['remaining_recovery_codes'] ?? null;
        $auditMetadata = [
            'platform_role' => $platformUser->platform_role,
            'used_backup_code' => $isBackupCode,
        ];
        if ($remainingRecoveryCodes !== null) {
            $auditMetadata['remaining_recovery_codes'] = $remainingRecoveryCodes;
        }

        $this->auditLogger->logPlatformEvent(
            platformUserId: $platformUser->id,
            action: 'PLATFORM_LOGIN_SUCCESS',
            auditMetadata: $auditMetadata,
            ipAddress: $request->ip(),
        );

        return $this->authenticatedResponse($platformUser, $remainingRecoveryCodes);
    }

    /**
     * Step 3: Regenerate 10 single-use backup recovery codes after verifying current password + TOTP.
     *
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function regenerateRecoveryCodes(
        Request $request,
        PlatformUser $platformUser,
        string $currentPassword,
        string $totpCode,
    ): array {
        if (! Hash::check($currentPassword, (string) $platformUser->password_hash)) {
            $this->auditLogger->logPlatformEvent(
                platformUserId: $platformUser->id,
                action: 'PLATFORM_MFA_RECOVERY_REGEN_FAILED',
                auditMetadata: ['reason' => 'invalid_password'],
                ipAddress: $request->ip(),
            );

            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_CURRENT_PASSWORD',
                    'message' => 'Current password is incorrect.',
                ],
            ];
        }

        if (
            ! $platformUser->is_mfa_enabled
            || ! is_string($platformUser->mfa_secret)
            || $platformUser->mfa_secret === ''
            || ! $this->totp->verifyCode($platformUser->mfa_secret, $totpCode)
        ) {
            $this->auditLogger->logPlatformEvent(
                platformUserId: $platformUser->id,
                action: 'PLATFORM_MFA_RECOVERY_REGEN_FAILED',
                auditMetadata: ['reason' => 'invalid_mfa_code'],
                ipAddress: $request->ip(),
            );

            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_MFA_CODE',
                    'message' => 'Invalid 6-digit authenticator verification code.',
                ],
            ];
        }

        $plainCodes = $this->totp->generateRecoveryCodes(10);
        $hashedCodes = $this->totp->hashRecoveryCodes($plainCodes);

        DB::connection('pgsql_platform_auth')->transaction(static function () use ($platformUser, $hashedCodes): void {
            PlatformUser::on('pgsql_platform_auth')
                ->where('id', $platformUser->id)
                ->lockForUpdate()
                ->first();

            DB::connection('pgsql_platform_auth')
                ->table('platform_users')
                ->where('id', $platformUser->id)
                ->update([
                    'mfa_recovery_codes' => json_encode($hashedCodes, JSON_THROW_ON_ERROR),
                    'updated_at' => now(),
                ]);
        });

        $this->auditLogger->logPlatformEvent(
            platformUserId: $platformUser->id,
            action: 'PLATFORM_MFA_RECOVERY_CODES_REGENERATED',
            auditMetadata: ['count' => count($plainCodes)],
            ipAddress: $request->ip(),
        );

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'recovery_codes_regenerated',
                'recovery_codes' => $plainCodes,
                'remaining_recovery_codes' => count($plainCodes),
            ],
        ];
    }

    private function establishPlatformSession(Request $request, PlatformUser $platformUser): void
    {
        $request->session()->regenerate();
        $request->session()->put('platform_user_id', $platformUser->id);
        $request->session()->put('platform_mfa_verified_at', now()->toIso8601String());
        $request->session()->put('platform_last_activity_at', now()->toIso8601String());
    }

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    private function authenticatedResponse(PlatformUser $platformUser, ?int $remainingRecoveryCodes = null): array
    {
        $body = [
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
        ];

        if ($remainingRecoveryCodes !== null) {
            $body['remaining_recovery_codes'] = $remainingRecoveryCodes;
        }

        return [
            'http_status' => Response::HTTP_OK,
            'body' => $body,
        ];
    }
}
