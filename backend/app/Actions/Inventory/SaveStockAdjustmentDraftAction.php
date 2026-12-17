<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Models\Branch;
use App\Models\StockAdjustment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Creates and updates DRAFT Stock Adjustment / Write-Off documents.
 */
final class SaveStockAdjustmentDraftAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly StockAdjustmentLineValidator $lineValidator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, adjustment: StockAdjustment}|array{ok: false, status: int, error: string, message: string}
     */
    public function createDraft(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $reasonCode = strtoupper((string) $data['reason_code']);
        $lines = is_array($data['lines'] ?? null) ? $data['lines'] : [];

        $validation = $this->lineValidator->validateReasonAndLines($tenant, $branch, $reasonCode, $lines);
        if (! $validation['ok']) {
            return $validation;
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $reasonCode, $validation, $ipAddress): array {
            $adjustment = StockAdjustment::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'adjustment_number' => $this->numberGenerator->next($tenant->id, 'stock_adjustments', 'adjustment_number', 'ADJ'),
                'adjustment_date' => isset($data['adjustment_date']) ? Carbon::parse((string) $data['adjustment_date'])->toDateString() : now()->toDateString(),
                'reason_code' => $reasonCode,
                'status' => 'DRAFT',
                'total_value_impact' => number_format($validation['total_value_impact'], 4, '.', ''),
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $this->lineValidator->replaceLines($tenant->id, $adjustment->id, $validation['prepared_lines']);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'STOCK_ADJUSTMENT_CREATED',
                targetType: 'stock_adjustment',
                targetId: $adjustment->id,
                auditMetadata: [
                    'adjustment_number' => $adjustment->adjustment_number,
                    'reason_code' => $reasonCode,
                    'line_count' => count($validation['prepared_lines']),
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'adjustment' => $adjustment->fresh(['branch', 'creator', 'approver', 'lines.product'])];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, adjustment: StockAdjustment}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, StockAdjustment $adjustment, array $data, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $adjustment, $data, $ipAddress): array {
            $locked = StockAdjustment::query()
                ->with('branch')
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($adjustment->id);

            if (! $locked instanceof StockAdjustment || $locked->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'ADJUSTMENT_NOT_EDITABLE',
                    'message' => 'Only DRAFT stock adjustments can be edited.',
                ];
            }

            $reasonCode = strtoupper((string) ($data['reason_code'] ?? $locked->reason_code));
            $lines = is_array($data['lines'] ?? null) ? $data['lines'] : [];

            /** @var Branch $branch */
            $branch = $locked->branch;
            $validation = $this->lineValidator->validateReasonAndLines($tenant, $branch, $reasonCode, $lines);
            if (! $validation['ok']) {
                return $validation;
            }

            $locked->forceFill([
                'adjustment_date' => isset($data['adjustment_date'])
                    ? Carbon::parse((string) $data['adjustment_date'])->toDateString()
                    : $locked->adjustment_date?->toDateString(),
                'reason_code' => $reasonCode,
                'total_value_impact' => number_format($validation['total_value_impact'], 4, '.', ''),
                'notes' => array_key_exists('notes', $data) ? $data['notes'] : $locked->notes,
            ])->save();

            $this->lineValidator->replaceLines($tenant->id, $locked->id, $validation['prepared_lines']);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: 'STOCK_ADJUSTMENT_UPDATED',
                targetType: 'stock_adjustment',
                targetId: $locked->id,
                auditMetadata: [
                    'adjustment_number' => $locked->adjustment_number,
                    'reason_code' => $reasonCode,
                    'line_count' => count($validation['prepared_lines']),
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'adjustment' => $locked->fresh(['branch', 'creator', 'approver', 'lines.product'])];
        });
    }
}
