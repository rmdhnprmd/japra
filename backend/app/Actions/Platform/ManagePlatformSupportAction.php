<?php

declare(strict_types=1);

namespace App\Actions\Platform;

use App\Models\PlatformUser;
use App\Services\Auth\TenantSessionService;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Support & Read-Only Impersonate Sessions (max 60m, requires explicit Tenant Admin approval — PRD 15 §4.3).
 */
final class ManagePlatformSupportAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly TenantSessionService $tenantSession,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listSessions(?string $status = null): array
    {
        $query = DB::connection('pgsql_super_admin')
            ->table('platform_support_sessions as s')
            ->join('tenants as t', 't.id', '=', 's.tenant_id')
            ->join('platform_users as p', 'p.id', '=', 's.platform_user_id')
            ->select([
                's.*',
                't.legal_name as tenant_legal_name',
                't.slug as tenant_slug',
                'p.full_name as operator_name',
                'p.email as operator_email',
            ])
            ->orderByDesc('s.created_at');

        if ($status !== null && $status !== '') {
            $query->where('s.status', strtoupper($status));
        }

        return $query->limit(100)->get()->map(static function (object $row): array {
            $effectiveStatus = (string) $row->status;
            if (
                $effectiveStatus === 'PENDING_APPROVAL'
                && $row->approval_expires_at !== null
                && Carbon::parse((string) $row->approval_expires_at)->isPast()
            ) {
                $effectiveStatus = 'EXPIRED';
            } elseif (
                $effectiveStatus === 'ACTIVE'
                && $row->session_expires_at !== null
                && Carbon::parse((string) $row->session_expires_at)->isPast()
            ) {
                $effectiveStatus = 'EXPIRED';
            }

            return [
                'id' => (string) $row->id,
                'tenant_id' => (string) $row->tenant_id,
                'tenant_legal_name' => (string) $row->tenant_legal_name,
                'tenant_slug' => (string) $row->tenant_slug,
                'platform_user_id' => (string) $row->platform_user_id,
                'operator_name' => (string) ($row->operator_name ?? 'Japra Support'),
                'operator_email' => (string) ($row->operator_email ?? ''),
                'reason' => (string) $row->reason,
                'status' => $effectiveStatus,
                'requested_duration_minutes' => isset($row->requested_duration_minutes) ? (int) $row->requested_duration_minutes : 60,
                'approval_expires_at' => $row->approval_expires_at !== null ? (string) $row->approval_expires_at : null,
                'approved_at' => $row->approved_at !== null ? (string) $row->approved_at : null,
                'rejected_at' => $row->rejected_at !== null ? (string) $row->rejected_at : null,
                'rejection_reason' => $row->rejection_reason !== null ? (string) $row->rejection_reason : null,
                'handoff_consumed_at' => $row->handoff_consumed_at !== null ? (string) $row->handoff_consumed_at : null,
                'session_expires_at' => $row->session_expires_at !== null ? (string) $row->session_expires_at : null,
                'ended_at' => $row->ended_at !== null ? (string) $row->ended_at : null,
                'created_at' => (string) $row->created_at,
            ];
        })->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function requestSession(
        PlatformUser $actor,
        string $tenantId,
        string $reason,
        ?string $ipAddress,
        int $requestedDurationMinutes = 60,
    ): array {
        $id = Uuid::v7()->toRfc4122();
        $now = now();
        $duration = min(60, max(15, $requestedDurationMinutes));
        $approvalExpiresAt = $now->copy()->addHours(24);
        $trimmedReason = trim($reason);

        DB::connection('pgsql_super_admin')->table('platform_support_sessions')->insert([
            'id' => $id,
            'tenant_id' => $tenantId,
            'platform_user_id' => $actor->id,
            'operator_name' => $actor->full_name,
            'operator_email' => $actor->email,
            'reason' => $trimmedReason,
            'requested_duration_minutes' => $duration,
            'approval_expires_at' => $approvalExpiresAt,
            'status' => 'PENDING_APPROVAL',
            'is_sample_data' => false,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        // Notify active Tenant Admins inside RLS context so they see the request immediately
        $this->tenantSession->runAsTenant($tenantId, function () use ($tenantId, $id, $actor, $trimmedReason, $duration): void {
            $this->notifications->notifyRoles(
                tenantId: $tenantId,
                roleCodes: ['TENANT_ADMIN', 'CO_ADMIN'],
                payload: [
                    'category' => 'SECURITY',
                    'severity' => 'WARNING',
                    'title' => 'Permintaan Akses Support Read-Only',
                    'body' => "{$actor->full_name} ({$actor->email}) meminta akses read-only selama {$duration} menit. Alasan: {$trimmedReason}",
                    'action_url' => '/workspace/controls',
                    'target_type' => 'platform_support_session',
                    'target_id' => $id,
                    'metadata' => [
                        'support_session_id' => $id,
                        'requested_duration_minutes' => $duration,
                    ],
                ],
            );
        });

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_SUPPORT_SESSION_REQUESTED',
            targetTenantId: $tenantId,
            targetType: 'platform_support_session',
            targetId: $id,
            auditMetadata: [
                'reason' => $trimmedReason,
                'requested_duration_minutes' => $duration,
                'approval_expires_at' => $approvalExpiresAt->toIso8601String(),
            ],
            ipAddress: $ipAddress,
        );

        return [
            'id' => $id,
            'tenant_id' => $tenantId,
            'status' => 'PENDING_APPROVAL',
            'reason' => $trimmedReason,
            'requested_duration_minutes' => $duration,
            'approval_expires_at' => $approvalExpiresAt->toIso8601String(),
            'read_only_enforced' => true,
            'max_duration_minutes' => 60,
        ];
    }

    /**
     * Issue a 60-second one-time handoff ticket once Tenant Admin has approved the support request.
     *
     * @return array{ok: bool, status?: int, error?: string, message?: string, handoff?: array<string, mixed>}
     */
    public function issueHandoff(PlatformUser $actor, string $sessionId, ?string $ipAddress): array
    {
        $conn = DB::connection('pgsql_super_admin');
        $session = $conn->table('platform_support_sessions')->where('id', $sessionId)->first();

        if ($session === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'SUPPORT_SESSION_NOT_FOUND',
                'message' => 'Support session not found.',
            ];
        }

        if ($session->status !== 'APPROVED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_CONFLICT,
                'error' => 'TENANT_ADMIN_APPROVAL_REQUIRED',
                'message' => 'Tenant Admin must explicitly approve this support session before handoff can be issued.',
            ];
        }

        $now = now();
        if (
            $session->approval_expires_at !== null
            && Carbon::parse((string) $session->approval_expires_at)->isPast()
        ) {
            $conn->table('platform_support_sessions')->where('id', $sessionId)->update([
                'status' => 'EXPIRED',
                'ended_at' => $now,
                'updated_at' => $now,
            ]);

            return [
                'ok' => false,
                'status' => Response::HTTP_CONFLICT,
                'error' => 'SUPPORT_APPROVAL_EXPIRED',
                'message' => 'Tenant Admin approval window has expired. Please submit a new request.',
            ];
        }

        $plainTicket = Str::random(48);
        $durationMinutes = min(60, max(15, (int) ($session->requested_duration_minutes ?? 60)));
        $handoffExpires = $now->copy()->addSeconds(60);
        $sessionExpires = $now->copy()->addMinutes($durationMinutes);

        $conn->table('platform_support_sessions')->where('id', $sessionId)->update([
            'status' => 'ACTIVE',
            'handoff_token_hash' => hash('sha256', $plainTicket),
            'handoff_expires_at' => $handoffExpires,
            'handoff_consumed_at' => null,
            'session_expires_at' => $sessionExpires,
            'updated_at' => $now,
        ]);

        $handoffUrl = rtrim((string) config('japra.erp_app_url', 'https://app.japra.com'), '/')
            .'/support-handoff?ticket='.urlencode($plainTicket);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_SUPPORT_HANDOFF_ISSUED',
            targetTenantId: (string) $session->tenant_id,
            targetType: 'platform_support_session',
            targetId: $sessionId,
            auditMetadata: [
                'duration_minutes' => $durationMinutes,
                'session_expires_at' => $sessionExpires->toIso8601String(),
            ],
            ipAddress: $ipAddress,
        );

        return [
            'ok' => true,
            'handoff' => [
                'session_id' => $sessionId,
                'tenant_id' => (string) $session->tenant_id,
                'handoff_ticket' => $plainTicket,
                'handoff_url' => $handoffUrl,
                'handoff_expires_at' => $handoffExpires->toIso8601String(),
                'session_expires_at' => $sessionExpires->toIso8601String(),
                'read_only_mode' => 'SET LOCAL TRANSACTION READ ONLY',
            ],
        ];
    }

    /**
     * @return array{ok: bool, status?: int, error?: string, message?: string}
     */
    public function revokeSession(PlatformUser $actor, string $sessionId, ?string $ipAddress): array
    {
        $conn = DB::connection('pgsql_super_admin');
        $session = $conn->table('platform_support_sessions')->where('id', $sessionId)->first();

        if ($session === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'SUPPORT_SESSION_NOT_FOUND',
                'message' => 'Support session not found.',
            ];
        }

        $now = now();
        $conn->table('platform_support_sessions')->where('id', $sessionId)->update([
            'status' => 'REVOKED',
            'ended_at' => $now,
            'handoff_token_hash' => null,
            'updated_at' => $now,
        ]);

        Cache::put("support_session:revoked:{$sessionId}", true, now()->addHours(2));

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_SUPPORT_SESSION_REVOKED',
            targetTenantId: (string) $session->tenant_id,
            targetType: 'platform_support_session',
            targetId: $sessionId,
            ipAddress: $ipAddress,
        );

        return ['ok' => true];
    }
}
