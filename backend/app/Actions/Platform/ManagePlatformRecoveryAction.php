<?php

declare(strict_types=1);

namespace App\Actions\Platform;

use App\Models\PlatformUser;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Recovery Queue management with mandatory 4-document legal verification (PRD 15 §4.1).
 */
final class ManagePlatformRecoveryAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listRequests(?string $status = null): array
    {
        $query = DB::connection('pgsql_super_admin')
            ->table('platform_recovery_requests as r')
            ->join('tenants as t', 't.id', '=', 'r.tenant_id')
            ->select([
                'r.*',
                't.legal_name as tenant_legal_name',
                't.slug as tenant_slug',
            ])
            ->orderByDesc('r.created_at');

        if ($status !== null && $status !== '') {
            $query->where('r.status', strtoupper($status));
        }

        return $query->limit(100)->get()->map(static fn (object $row): array => [
            'id' => (string) $row->id,
            'tenant_id' => (string) $row->tenant_id,
            'tenant_legal_name' => (string) $row->tenant_legal_name,
            'tenant_slug' => (string) $row->tenant_slug,
            'request_type' => (string) $row->request_type,
            'requester_name' => (string) $row->requester_name,
            'requester_email' => (string) $row->requester_email,
            'target_user_id' => $row->target_user_id !== null ? (string) $row->target_user_id : null,
            'ktp_verified' => (bool) $row->ktp_verified,
            'nib_verified' => (bool) $row->nib_verified,
            'siup_verified' => (bool) $row->siup_verified,
            'akta_verified' => (bool) $row->akta_verified,
            'verification_notes' => $row->verification_notes !== null ? (string) $row->verification_notes : null,
            'status' => (string) $row->status,
            'decided_by' => $row->decided_by !== null ? (string) $row->decided_by : null,
            'decided_at' => $row->decided_at !== null ? (string) $row->decided_at : null,
            'signed_download_expires_at' => $row->signed_download_expires_at !== null ? (string) $row->signed_download_expires_at : null,
            'created_at' => (string) $row->created_at,
        ])->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createRequest(PlatformUser $actor, array $data, ?string $ipAddress): array
    {
        $id = Uuid::v7()->toRfc4122();
        $now = now();

        DB::connection('pgsql_super_admin')->table('platform_recovery_requests')->insert([
            'id' => $id,
            'tenant_id' => (string) $data['tenant_id'],
            'request_type' => strtoupper((string) $data['request_type']),
            'requester_name' => trim((string) $data['requester_name']),
            'requester_email' => strtolower(trim((string) $data['requester_email'])),
            'target_user_id' => $data['target_user_id'] ?? null,
            'verification_notes' => $data['verification_notes'] ?? null,
            'status' => 'PENDING',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_RECOVERY_REQUEST_CREATED',
            targetTenantId: (string) $data['tenant_id'],
            targetType: 'platform_recovery_request',
            targetId: $id,
            auditMetadata: ['request_type' => strtoupper((string) $data['request_type'])],
            ipAddress: $ipAddress,
        );

        return [
            'id' => $id,
            'tenant_id' => (string) $data['tenant_id'],
            'request_type' => strtoupper((string) $data['request_type']),
            'status' => 'PENDING',
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: bool, status?: int, error?: string, message?: string, recovery_request?: array<string, mixed>}
     */
    public function decideRequest(PlatformUser $actor, string $requestId, array $data, ?string $ipAddress): array
    {
        $conn = DB::connection('pgsql_super_admin');
        $existing = $conn->table('platform_recovery_requests')->where('id', $requestId)->first();

        if ($existing === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'RECOVERY_REQUEST_NOT_FOUND',
                'message' => 'Recovery request not found.',
            ];
        }

        if ($existing->status !== 'PENDING') {
            return [
                'ok' => false,
                'status' => Response::HTTP_CONFLICT,
                'error' => 'RECOVERY_ALREADY_DECIDED',
                'message' => 'This recovery request has already been decided.',
            ];
        }

        $decision = strtoupper((string) $data['decision']);
        $ktp = (bool) ($data['ktp_verified'] ?? false);
        $nib = (bool) ($data['nib_verified'] ?? false);
        $siup = (bool) ($data['siup_verified'] ?? false);
        $akta = (bool) ($data['akta_verified'] ?? false);

        if ($decision === 'APPROVE' && ! ($ktp && $nib && $siup && $akta)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'FOUR_LEGAL_DOCUMENTS_REQUIRED',
                'message' => 'All 4 legal documents (KTP Direktur, NIB, SIUP, Akta Notaris) must be verified before approving recovery.',
            ];
        }

        $signedToken = null;
        $signedExpiresAt = null;
        $now = now();

        if ($decision === 'APPROVE') {
            if ($existing->request_type === 'SINGLE_OWNER_2FA_RESET' && $existing->target_user_id !== null) {
                $conn->table('users')
                    ->where('id', $existing->target_user_id)
                    ->where('tenant_id', $existing->tenant_id)
                    ->update([
                        'is_mfa_enabled' => false,
                        'mfa_secret' => null,
                        'mfa_recovery_codes' => null,
                        'updated_at' => $now,
                    ]);
            } elseif ($existing->request_type === 'COLD_STORAGE_ARCHIVE_DOWNLOAD') {
                $signedToken = Str::random(64);
                $signedExpiresAt = $now->copy()->addHours(24);
            }
        }

        $finalStatus = $decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';

        $conn->table('platform_recovery_requests')->where('id', $requestId)->update([
            'ktp_verified' => $ktp,
            'nib_verified' => $nib,
            'siup_verified' => $siup,
            'akta_verified' => $akta,
            'verification_notes' => trim((string) ($data['verification_notes'] ?? '')),
            'status' => $finalStatus,
            'decided_by' => $actor->id,
            'decided_at' => $now,
            'signed_download_token' => $signedToken !== null ? hash('sha256', $signedToken) : null,
            'signed_download_expires_at' => $signedExpiresAt,
            'updated_at' => $now,
        ]);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: $decision === 'APPROVE' ? 'PLATFORM_RECOVERY_APPROVED' : 'PLATFORM_RECOVERY_REJECTED',
            targetTenantId: (string) $existing->tenant_id,
            targetType: 'platform_recovery_request',
            targetId: $requestId,
            auditMetadata: [
                'request_type' => $existing->request_type,
                'four_docs_verified' => $ktp && $nib && $siup && $akta,
            ],
            ipAddress: $ipAddress,
        );

        return [
            'ok' => true,
            'recovery_request' => [
                'id' => $requestId,
                'status' => $finalStatus,
                'request_type' => (string) $existing->request_type,
                'signed_download_token' => $signedToken,
                'signed_download_expires_at' => $signedExpiresAt?->toIso8601String(),
            ],
        ];
    }
}
