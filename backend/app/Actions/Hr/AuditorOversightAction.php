<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Enums\SecurityAuditEventType;
use App\Models\PayrollBatch;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Unauthenticated Public Auditor Oversight resolver & one-time cryptographic decision handler
 * using PostgreSQL SECURITY DEFINER resolve_auditor_payroll_oversight() (PRD 05 §6.7.4, Tech 11 §2.1).
 */
final class AuditorOversightAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function show(string $rawToken): array
    {
        $resolved = $this->resolveByToken($rawToken);
        if (! $resolved['ok']) {
            return $resolved;
        }

        $row = $resolved['resolved'];
        $conn = DB::connection('pgsql_write');

        $summary = $conn->transaction(static function () use ($conn, $row): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [(string) $row->tenant_id]);

            $batch = $conn->table('payroll_batches as pb')
                ->leftJoin('branches as b', 'b.id', '=', 'pb.branch_id')
                ->where('pb.tenant_id', $row->tenant_id)
                ->where('pb.id', $row->payroll_batch_id)
                ->first([
                    'pb.id',
                    'pb.batch_number',
                    'pb.period_year_month',
                    'pb.batch_scope',
                    'pb.status',
                    'pb.total_gross_amount',
                    'pb.total_net_amount',
                    'pb.auditor_challenge_expires_at',
                    'pb.auditor_challenge_consumed_at',
                    'pb.auditor_signed_at',
                    'pb.auditor_decision_reason',
                    'b.name as branch_name',
                ]);

            $tenant = $conn->table('tenants')
                ->where('id', $row->tenant_id)
                ->first(['legal_name', 'display_name']);

            $recipientCount = (int) $conn->table('payroll_batch_items')
                ->where('tenant_id', $row->tenant_id)
                ->where('payroll_batch_id', $row->payroll_batch_id)
                ->count();

            $expiresAt = $batch?->auditor_challenge_expires_at ? Carbon::parse((string) $batch->auditor_challenge_expires_at) : null;
            $isExpired = $expiresAt !== null && $expiresAt->isPast();
            $isConsumed = $batch?->auditor_challenge_consumed_at !== null;

            return [
                'payroll_batch_id' => (string) $batch?->id,
                'batch_number' => $batch?->batch_number,
                'period_year_month' => $batch?->period_year_month,
                'batch_scope' => $batch?->batch_scope,
                'status' => $batch?->status,
                'tenant_legal_name' => $tenant?->legal_name,
                'tenant_display_name' => $tenant?->display_name,
                'branch_name' => $batch?->branch_name,
                'recipient_count' => $recipientCount,
                'total_gross_amount' => (float) ($batch?->total_gross_amount ?? 0),
                'total_net_amount' => (float) ($batch?->total_net_amount ?? 0),
                'expires_at' => $expiresAt?->toIso8601String(),
                'consumed_at' => $batch?->auditor_challenge_consumed_at
                    ? Carbon::parse((string) $batch->auditor_challenge_consumed_at)->toIso8601String()
                    : null,
                'signed_at' => $batch?->auditor_signed_at
                    ? Carbon::parse((string) $batch->auditor_signed_at)->toIso8601String()
                    : null,
                'auditor_decision_reason' => $batch?->auditor_decision_reason,
                'is_expired' => $isExpired,
                'is_consumed' => $isConsumed,
                'can_decide' => ! $isExpired && ! $isConsumed && $batch?->status === 'AWAITING_AUDITOR_SIGN_OFF',
            ];
        });

        return ['ok' => true, 'body' => $summary];
    }

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function decide(
        string $rawToken,
        string $decision,
        ?string $reason,
        ?string $ipAddress = null,
    ): array {
        $resolved = $this->resolveByToken($rawToken);
        if (! $resolved['ok']) {
            return $resolved;
        }

        $row = $resolved['resolved'];
        $tenantId = (string) $row->tenant_id;
        $batchId = (string) $row->payroll_batch_id;
        $normalized = strtoupper($decision);

        if ($normalized === 'REJECT' && trim((string) $reason) === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'REJECTION_REASON_REQUIRED',
                'message' => 'A written reason is required when rejecting Owner Payroll.',
            ];
        }

        $conn = DB::connection('pgsql_write');

        $result = $conn->transaction(function () use ($conn, $tenantId, $batchId, $rawToken, $normalized, $reason, $ipAddress): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            /** @var PayrollBatch|null $batch */
            $batch = PayrollBatch::on('pgsql_write')
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->find($batchId);

            if (! $batch instanceof PayrollBatch) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'OVERSIGHT_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'];
            }

            if ($batch->auditor_challenge_consumed_at !== null) {
                return ['ok' => false, 'status' => Response::HTTP_GONE, 'error' => 'CHALLENGE_ALREADY_CONSUMED', 'message' => 'This one-time auditor oversight link has already been used.'];
            }

            if ($batch->auditor_challenge_expires_at !== null && $batch->auditor_challenge_expires_at->isPast()) {
                return ['ok' => false, 'status' => Response::HTTP_GONE, 'error' => 'CHALLENGE_EXPIRED', 'message' => 'This 24-hour auditor oversight link has expired.'];
            }

            if ($batch->status !== 'AWAITING_AUDITOR_SIGN_OFF') {
                return ['ok' => false, 'status' => Response::HTTP_CONFLICT, 'error' => 'INVALID_BATCH_STATE', 'message' => "Batch status {$batch->status} is no longer awaiting auditor sign-off."];
            }

            $now = now();
            if ($normalized === 'APPROVE') {
                $oversightToken = hash('sha256', "{$rawToken}:{$batch->id}:{$now->timestamp}");
                $batch->forceFill([
                    'status' => 'APPROVED_FOR_DISBURSEMENT',
                    'secondary_oversight_token' => $oversightToken,
                    'auditor_signed_at' => $now,
                    'auditor_challenge_consumed_at' => $now,
                    'approved_at' => $now,
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenantId,
                    branchId: $batch->branch_id,
                    actorId: null,
                    eventType: SecurityAuditEventType::OWNER_PAYROLL_AUDITOR_SIGNED->value,
                    targetType: 'payroll_batch',
                    targetId: $batch->id,
                    auditMetadata: [
                        'batch_number' => $batch->batch_number,
                        'period_year_month' => $batch->period_year_month,
                        'total_net_amount' => (float) $batch->total_net_amount,
                    ],
                    ipAddress: $ipAddress,
                );
            } else {
                $batch->forceFill([
                    'status' => 'REJECTED_BY_AUDITOR',
                    'auditor_decision_reason' => trim((string) $reason),
                    'auditor_challenge_consumed_at' => $now,
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenantId,
                    branchId: $batch->branch_id,
                    actorId: null,
                    eventType: SecurityAuditEventType::OWNER_PAYROLL_AUDITOR_REJECTED->value,
                    targetType: 'payroll_batch',
                    targetId: $batch->id,
                    auditMetadata: [
                        'batch_number' => $batch->batch_number,
                        'reason' => trim((string) $reason),
                    ],
                    ipAddress: $ipAddress,
                );
            }

            return [
                'ok' => true,
                'body' => [
                    'payroll_batch_id' => $batch->id,
                    'batch_number' => $batch->batch_number,
                    'status' => $batch->status,
                    'auditor_signed_at' => $batch->auditor_signed_at?->toIso8601String(),
                    'consumed_at' => $batch->auditor_challenge_consumed_at?->toIso8601String(),
                ],
            ];
        });

        return $result;
    }

    /**
     * @return array{ok: true, resolved: object}|array{ok: false, status: int, error: string, message: string}
     */
    private function resolveByToken(string $rawToken): array
    {
        $clean = trim($rawToken);
        if (preg_match('/^[a-f0-9]{64}$/i', $clean) !== 1) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'OVERSIGHT_TOKEN_INVALID',
                'message' => 'Auditor oversight token is invalid or malformed.',
            ];
        }

        $challengeHash = hash('sha256', $clean);
        $resolved = DB::connection('pgsql_write')->selectOne(
            'SELECT * FROM resolve_auditor_payroll_oversight(?)',
            [$challengeHash],
        );

        if ($resolved === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'OVERSIGHT_TOKEN_NOT_FOUND',
                'message' => 'Auditor oversight challenge was not found.',
            ];
        }

        return ['ok' => true, 'resolved' => $resolved];
    }
}
