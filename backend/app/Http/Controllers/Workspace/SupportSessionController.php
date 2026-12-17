<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Tenant-side Read-Only Support Impersonation Approval, Rejection & Revocation (L2-PLAT-02).
 * Runs strictly under FORCE ROW LEVEL SECURITY via app_runtime + TenantScope.
 */
final class SupportSessionController extends Controller
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $rows = DB::table('platform_support_sessions')
            ->where('tenant_id', $actor->tenant_id)
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        $sessions = $rows->map(static function (object $row): array {
            $status = (string) $row->status;
            if (
                $status === 'PENDING_APPROVAL'
                && $row->approval_expires_at !== null
                && Carbon::parse((string) $row->approval_expires_at)->isPast()
            ) {
                $status = 'EXPIRED';
            } elseif (
                $status === 'ACTIVE'
                && $row->session_expires_at !== null
                && Carbon::parse((string) $row->session_expires_at)->isPast()
            ) {
                $status = 'EXPIRED';
            }

            return [
                'id' => (string) $row->id,
                'tenant_id' => (string) $row->tenant_id,
                'platform_user_id' => (string) $row->platform_user_id,
                'operator_name' => (string) ($row->operator_name ?? 'Japra Support'),
                'operator_email' => (string) ($row->operator_email ?? ''),
                'reason' => (string) $row->reason,
                'status' => $status,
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

        return response()->json([
            'support_sessions' => $sessions,
        ]);
    }

    public function approve(Request $request, string $sessionId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $validated = $request->validate([
            'duration_minutes' => ['nullable', 'integer', 'min:15', 'max:60'],
        ]);

        $row = DB::table('platform_support_sessions')
            ->where('tenant_id', $actor->tenant_id)
            ->where('id', $sessionId)
            ->lockForUpdate()
            ->first();

        if ($row === null) {
            return response()->json([
                'error' => 'SUPPORT_SESSION_NOT_FOUND',
                'message' => 'Support access request not found for this workspace.',
            ], Response::HTTP_NOT_FOUND);
        }

        if ($row->status !== 'PENDING_APPROVAL') {
            return response()->json([
                'error' => 'SUPPORT_SESSION_STATE_CONFLICT',
                'message' => 'Only pending support access requests can be approved.',
            ], Response::HTTP_CONFLICT);
        }

        $now = now();
        if (
            $row->approval_expires_at !== null
            && Carbon::parse((string) $row->approval_expires_at)->isPast()
        ) {
            DB::table('platform_support_sessions')
                ->where('id', $sessionId)
                ->update([
                    'status' => 'EXPIRED',
                    'ended_at' => $now,
                    'updated_at' => $now,
                ]);

            return response()->json([
                'error' => 'SUPPORT_APPROVAL_EXPIRED',
                'message' => 'This support access request has expired before approval.',
            ], Response::HTTP_CONFLICT);
        }

        $durationMinutes = isset($validated['duration_minutes'])
            ? (int) $validated['duration_minutes']
            : min(60, max(15, (int) ($row->requested_duration_minutes ?? 60)));
        $approvalWindowExpiresAt = $now->copy()->addMinutes(30);

        DB::table('platform_support_sessions')
            ->where('id', $sessionId)
            ->update([
                'status' => 'APPROVED',
                'approved_by_user_id' => $actor->id,
                'approved_at' => $now,
                'requested_duration_minutes' => $durationMinutes,
                'approval_expires_at' => $approvalWindowExpiresAt,
                'updated_at' => $now,
            ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $actor->tenant_id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'SUPPORT_SESSION_APPROVED',
            targetType: 'platform_support_session',
            targetId: $sessionId,
            auditMetadata: [
                'duration_minutes' => $durationMinutes,
                'approval_expires_at' => $approvalWindowExpiresAt->toIso8601String(),
                'operator_email' => $row->operator_email ?? null,
            ],
            ipAddress: $request->ip(),
        );

        $this->auditLogger->logPlatformEvent(
            platformUserId: (string) $row->platform_user_id,
            action: 'PLATFORM_SUPPORT_SESSION_APPROVED_BY_TENANT',
            targetTenantId: $actor->tenant_id,
            targetType: 'platform_support_session',
            targetId: $sessionId,
            auditMetadata: [
                'approved_by_user_id' => $actor->id,
                'duration_minutes' => $durationMinutes,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'approved',
            'support_session' => [
                'id' => $sessionId,
                'status' => 'APPROVED',
                'requested_duration_minutes' => $durationMinutes,
                'approved_at' => $now->toIso8601String(),
                'approval_expires_at' => $approvalWindowExpiresAt->toIso8601String(),
            ],
        ]);
    }

    public function reject(Request $request, string $sessionId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $row = DB::table('platform_support_sessions')
            ->where('tenant_id', $actor->tenant_id)
            ->where('id', $sessionId)
            ->lockForUpdate()
            ->first();

        if ($row === null) {
            return response()->json([
                'error' => 'SUPPORT_SESSION_NOT_FOUND',
                'message' => 'Support access request not found for this workspace.',
            ], Response::HTTP_NOT_FOUND);
        }

        if ($row->status !== 'PENDING_APPROVAL') {
            return response()->json([
                'error' => 'SUPPORT_SESSION_STATE_CONFLICT',
                'message' => 'Only pending support access requests can be rejected.',
            ], Response::HTTP_CONFLICT);
        }

        $now = now();
        $rejectionReason = isset($validated['reason']) && trim((string) $validated['reason']) !== ''
            ? trim((string) $validated['reason'])
            : 'Rejected by Tenant Admin.';

        DB::table('platform_support_sessions')
            ->where('id', $sessionId)
            ->update([
                'status' => 'REJECTED',
                'rejected_by_user_id' => $actor->id,
                'rejected_at' => $now,
                'rejection_reason' => $rejectionReason,
                'ended_at' => $now,
                'updated_at' => $now,
            ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $actor->tenant_id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'SUPPORT_SESSION_REJECTED',
            targetType: 'platform_support_session',
            targetId: $sessionId,
            auditMetadata: ['rejection_reason' => $rejectionReason],
            ipAddress: $request->ip(),
        );

        $this->auditLogger->logPlatformEvent(
            platformUserId: (string) $row->platform_user_id,
            action: 'PLATFORM_SUPPORT_SESSION_REJECTED_BY_TENANT',
            targetTenantId: $actor->tenant_id,
            targetType: 'platform_support_session',
            targetId: $sessionId,
            auditMetadata: ['rejected_by_user_id' => $actor->id, 'rejection_reason' => $rejectionReason],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'rejected',
            'support_session' => [
                'id' => $sessionId,
                'status' => 'REJECTED',
                'rejected_at' => $now->toIso8601String(),
                'rejection_reason' => $rejectionReason,
            ],
        ]);
    }

    public function revoke(Request $request, string $sessionId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $row = DB::table('platform_support_sessions')
            ->where('tenant_id', $actor->tenant_id)
            ->where('id', $sessionId)
            ->lockForUpdate()
            ->first();

        if ($row === null) {
            return response()->json([
                'error' => 'SUPPORT_SESSION_NOT_FOUND',
                'message' => 'Support access session not found for this workspace.',
            ], Response::HTTP_NOT_FOUND);
        }

        if (! in_array($row->status, ['APPROVED', 'ACTIVE'], true)) {
            return response()->json([
                'error' => 'SUPPORT_SESSION_STATE_CONFLICT',
                'message' => 'Only approved or active support sessions can be revoked.',
            ], Response::HTTP_CONFLICT);
        }

        $now = now();
        DB::table('platform_support_sessions')
            ->where('id', $sessionId)
            ->update([
                'status' => 'REVOKED',
                'ended_at' => $now,
                'handoff_token_hash' => null,
                'updated_at' => $now,
            ]);

        Cache::put("support_session:revoked:{$sessionId}", true, now()->addHours(2));

        $this->auditLogger->logTenantEvent(
            tenantId: $actor->tenant_id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'SUPPORT_SESSION_REVOKED_BY_TENANT',
            targetType: 'platform_support_session',
            targetId: $sessionId,
            ipAddress: $request->ip(),
        );

        $this->auditLogger->logPlatformEvent(
            platformUserId: (string) $row->platform_user_id,
            action: 'PLATFORM_SUPPORT_SESSION_REVOKED_BY_TENANT',
            targetTenantId: $actor->tenant_id,
            targetType: 'platform_support_session',
            targetId: $sessionId,
            auditMetadata: ['revoked_by_user_id' => $actor->id],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'revoked',
            'support_session' => [
                'id' => $sessionId,
                'status' => 'REVOKED',
                'ended_at' => $now->toIso8601String(),
            ],
        ]);
    }
}
