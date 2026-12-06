<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Enums\SecurityAuditEventType;
use App\Models\Branch;
use App\Models\TaxAmendmentRecord;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages SPT Pembetulan records for late cross-period offline POS tax amendments
 * (`TAX_RETROACTIVE_AMENDMENT_REQUIRED` -> `EXPORTED_DRAFT` -> `AMENDMENT_FILED`, PRD 18 §5.5).
 */
final class ManageTaxAmendmentAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): TaxAmendmentRecord
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $ipAddress): TaxAmendmentRecord {
            $record = TaxAmendmentRecord::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'pos_order_id' => $data['pos_order_id'] ?? null,
                'original_period_ym' => (string) $data['original_period_ym'],
                'amended_period_ym' => (string) ($data['amended_period_ym'] ?? now()->format('Y-m')),
                'tax_type' => strtoupper((string) ($data['tax_type'] ?? 'PPN')),
                'dpp_amount' => number_format((float) $data['dpp_amount'], 4, '.', ''),
                'tax_amount' => number_format((float) $data['tax_amount'], 4, '.', ''),
                'status' => 'TAX_RETROACTIVE_AMENDMENT_REQUIRED',
                'notes' => $data['notes'] ?? null,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: SecurityAuditEventType::TAX_RETROACTIVE_AMENDMENT_REQUIRED->value,
                targetType: 'tax_amendment_record',
                targetId: $record->id,
                auditMetadata: [
                    'original_period_ym' => $record->original_period_ym,
                    'tax_type' => $record->tax_type,
                    'tax_amount' => (float) $record->tax_amount,
                ],
                ipAddress: $ipAddress,
            );

            return $record->load(['branch', 'filer']);
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, record: TaxAmendmentRecord}|array{ok: false, status: int, error: string, message: string}
     */
    public function fileAmendment(Tenant $tenant, User $actor, TaxAmendmentRecord $record, array $data, ?string $ipAddress = null): array
    {
        /** @var array{ok: true, record: TaxAmendmentRecord}|array{ok: false, status: int, error: string, message: string} $result */
        $result = DB::transaction(function () use ($tenant, $actor, $record, $data, $ipAddress): array {
            $lockedRecord = TaxAmendmentRecord::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($record->id);

            if (! $lockedRecord instanceof TaxAmendmentRecord) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'TAX_AMENDMENT_NOT_FOUND',
                    'message' => 'SPT Pembetulan record not found.',
                ];
            }

            if ($lockedRecord->status === 'AMENDMENT_FILED') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'ALREADY_FILED',
                    'message' => 'This SPT Pembetulan record has already been filed with a BPE number.',
                ];
            }

            $lockedRecord->forceFill([
                'status' => 'AMENDMENT_FILED',
                'bpe_number' => trim((string) $data['bpe_number']),
                'filed_by' => $actor->id,
                'filed_at' => now(),
                'notes' => $data['notes'] ?? $lockedRecord->notes,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedRecord->branch_id,
                actorId: $actor->id,
                eventType: 'TAX_AMENDMENT_FILED',
                targetType: 'tax_amendment_record',
                targetId: $lockedRecord->id,
                auditMetadata: ['bpe_number' => $lockedRecord->bpe_number, 'original_period_ym' => $lockedRecord->original_period_ym],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'record' => $lockedRecord->fresh(['branch', 'filer'])];
        });

        return $result;
    }
}
