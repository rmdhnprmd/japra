<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages effective-dated foreign exchange rates (list, upsert, update, delete)
 * with audit logging and reference-integrity guards against posted FX activity.
 */
final class ManageExchangeRateAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listExchangeRates(string $tenantId, ?string $fromCurrency = null, int $limit = 100): array
    {
        $query = DB::table('exchange_rates')
            ->where('tenant_id', $tenantId);

        if ($fromCurrency !== null && $fromCurrency !== '') {
            $query->where('from_currency', strtoupper(trim($fromCurrency)));
        }

        return $query
            ->orderByDesc('effective_date')
            ->orderByDesc('id')
            ->limit(max(1, min(200, $limit)))
            ->get()
            ->map(static fn (object $r): array => [
                'id' => (string) $r->id,
                'from_currency' => (string) $r->from_currency,
                'to_currency' => (string) $r->to_currency,
                'rate' => (float) $r->rate,
                'effective_date' => (string) $r->effective_date,
                'source' => (string) $r->source,
                'notes' => $r->notes !== null ? (string) $r->notes : null,
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function upsertExchangeRate(string $tenantId, ?string $actorId, array $data): array
    {
        $from = strtoupper(trim((string) $data['from_currency']));
        $to = strtoupper(trim((string) ($data['to_currency'] ?? 'IDR')));
        $effectiveDate = (string) $data['effective_date'];
        $rate = round((float) $data['rate'], 6);
        $source = strtoupper((string) ($data['source'] ?? 'MANUAL'));
        $notes = isset($data['notes']) ? trim((string) $data['notes']) : null;
        $now = now();

        $existing = DB::table('exchange_rates')
            ->where('tenant_id', $tenantId)
            ->where('from_currency', $from)
            ->where('to_currency', $to)
            ->where('effective_date', $effectiveDate)
            ->first();

        if ($existing !== null) {
            DB::table('exchange_rates')
                ->where('tenant_id', $tenantId)
                ->where('id', $existing->id)
                ->update([
                    'rate' => number_format($rate, 6, '.', ''),
                    'source' => $source,
                    'notes' => $notes,
                    'created_by' => $actorId,
                    'updated_at' => $now,
                ]);
            $id = (string) $existing->id;
        } else {
            $id = Uuid::v7()->toRfc4122();
            DB::table('exchange_rates')->insert([
                'id' => $id,
                'tenant_id' => $tenantId,
                'from_currency' => $from,
                'to_currency' => $to,
                'rate' => number_format($rate, 6, '.', ''),
                'effective_date' => $effectiveDate,
                'source' => $source,
                'notes' => $notes,
                'created_by' => $actorId,
                'is_sample_data' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: null,
            actorId: $actorId,
            eventType: 'FINANCE_EXCHANGE_RATE_UPSERTED',
            targetType: 'exchange_rates',
            targetId: $id,
            auditMetadata: ['pair' => "{$from}/{$to}", 'rate' => $rate, 'effective_date' => $effectiveDate, 'source' => $source],
        );

        return [
            'id' => $id,
            'from_currency' => $from,
            'to_currency' => $to,
            'rate' => $rate,
            'effective_date' => $effectiveDate,
            'source' => $source,
            'notes' => $notes,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, data: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateExchangeRate(string $tenantId, string $actorId, string $rateId, array $data): array
    {
        $row = DB::table('exchange_rates')
            ->where('tenant_id', $tenantId)
            ->where('id', $rateId)
            ->first();

        if ($row === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'EXCHANGE_RATE_NOT_FOUND',
                'message' => 'Exchange rate record not found.',
            ];
        }

        $from = strtoupper(trim((string) $row->from_currency));
        $to = strtoupper(trim((string) $row->to_currency));
        $effectiveDate = (string) $data['effective_date'];
        $rate = round((float) $data['rate'], 6);
        $source = strtoupper((string) ($data['source'] ?? $row->source));
        $notes = array_key_exists('notes', $data)
            ? (trim((string) ($data['notes'] ?? '')) ?: null)
            : ($row->notes !== null ? (string) $row->notes : null);

        if ($effectiveDate !== (string) $row->effective_date) {
            $duplicate = DB::table('exchange_rates')
                ->where('tenant_id', $tenantId)
                ->where('from_currency', $from)
                ->where('to_currency', $to)
                ->where('effective_date', $effectiveDate)
                ->where('id', '!=', $row->id)
                ->exists();

            if ($duplicate) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'EXCHANGE_RATE_DUPLICATE_DATE',
                    'message' => "An exchange rate for {$from}/{$to} on {$effectiveDate} already exists.",
                ];
            }
        }

        DB::table('exchange_rates')
            ->where('tenant_id', $tenantId)
            ->where('id', $row->id)
            ->update([
                'rate' => number_format($rate, 6, '.', ''),
                'effective_date' => $effectiveDate,
                'source' => $source,
                'notes' => $notes,
                'updated_at' => now(),
            ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: null,
            actorId: $actorId,
            eventType: 'FINANCE_EXCHANGE_RATE_UPDATED',
            targetType: 'exchange_rates',
            targetId: (string) $row->id,
            auditMetadata: ['pair' => "{$from}/{$to}", 'rate' => $rate, 'effective_date' => $effectiveDate, 'source' => $source],
        );

        return [
            'ok' => true,
            'data' => [
                'id' => (string) $row->id,
                'from_currency' => $from,
                'to_currency' => $to,
                'rate' => $rate,
                'effective_date' => $effectiveDate,
                'source' => $source,
                'notes' => $notes,
            ],
        ];
    }

    /**
     * @return array{ok: true, deleted_id: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function deleteExchangeRate(string $tenantId, string $actorId, string $rateId): array
    {
        $row = DB::table('exchange_rates')
            ->where('tenant_id', $tenantId)
            ->where('id', $rateId)
            ->first();

        if ($row === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'EXCHANGE_RATE_NOT_FOUND',
                'message' => 'Exchange rate record not found.',
            ];
        }

        $from = strtoupper(trim((string) $row->from_currency));
        $effectiveDate = (string) $row->effective_date;

        $usedByTx = DB::table('fx_transactions')
            ->where('tenant_id', $tenantId)
            ->where('currency_code', $from)
            ->where('booking_date', $effectiveDate)
            ->exists();

        $usedByReval = DB::table('fx_revaluation_runs')
            ->where('tenant_id', $tenantId)
            ->where('currency_code', $from)
            ->where('revaluation_date', $effectiveDate)
            ->exists();

        if ($usedByTx || $usedByReval) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'EXCHANGE_RATE_IN_USE',
                'message' => "Exchange rate {$from}/{$row->to_currency} ({$effectiveDate}) is referenced by posted FX transactions or revaluations and cannot be deleted.",
            ];
        }

        $deletedId = (string) $row->id;
        DB::table('exchange_rates')
            ->where('tenant_id', $tenantId)
            ->where('id', $deletedId)
            ->delete();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: null,
            actorId: $actorId,
            eventType: 'FINANCE_EXCHANGE_RATE_DELETED',
            targetType: 'exchange_rates',
            targetId: $deletedId,
            auditMetadata: ['pair' => "{$from}/{$row->to_currency}", 'effective_date' => $effectiveDate, 'rate' => (float) $row->rate],
        );

        return ['ok' => true, 'deleted_id' => $deletedId];
    }
}
