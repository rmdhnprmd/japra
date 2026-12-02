<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Services\Finance\FxAccountingService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages foreign-currency AR/AP positions, realized FX settlements, and period-end unrealized FX revaluations.
 */
final class ManageFxRevaluationAction
{
    public function __construct(
        private readonly FxAccountingService $fxService,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listTransactions(string $tenantId, ?string $branchId = null, ?string $status = null): array
    {
        $query = DB::table('fx_transactions as t')
            ->leftJoin('branches as b', 'b.id', '=', 't.branch_id')
            ->where('t.tenant_id', $tenantId)
            ->select(['t.*', 'b.name as branch_name']);

        if ($branchId !== null && $branchId !== '') {
            $query->where('t.branch_id', $branchId);
        }
        if ($status !== null && $status !== '') {
            $query->where('t.status', strtoupper($status));
        }

        return $query
            ->orderByDesc('t.booking_date')
            ->orderByDesc('t.id')
            ->limit(150)
            ->get()
            ->map(static fn (object $r): array => [
                'id' => (string) $r->id,
                'branch_id' => (string) $r->branch_id,
                'branch_name' => $r->branch_name !== null ? (string) $r->branch_name : null,
                'direction' => (string) $r->direction,
                'reference_type' => (string) $r->reference_type,
                'reference_code' => (string) $r->reference_code,
                'counterparty_name' => $r->counterparty_name !== null ? (string) $r->counterparty_name : null,
                'currency_code' => (string) $r->currency_code,
                'foreign_amount' => (float) $r->foreign_amount,
                'booking_rate' => (float) $r->booking_rate,
                'booking_base_amount' => (float) $r->booking_base_amount,
                'booking_date' => (string) $r->booking_date,
                'settlement_rate' => $r->settlement_rate !== null ? (float) $r->settlement_rate : null,
                'settlement_base_amount' => $r->settlement_base_amount !== null ? (float) $r->settlement_base_amount : null,
                'settled_at' => $r->settled_at !== null ? (string) $r->settled_at : null,
                'realized_gain_loss_idr' => $r->realized_gain_loss_idr !== null ? (float) $r->realized_gain_loss_idr : null,
                'settlement_journal_entry_id' => $r->settlement_journal_entry_id !== null ? (string) $r->settlement_journal_entry_id : null,
                'status' => (string) $r->status,
                'notes' => $r->notes !== null ? (string) $r->notes : null,
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function createTransaction(string $tenantId, string $actorId, array $data): array
    {
        $branchId = (string) $data['branch_id'];
        $currency = strtoupper(trim((string) $data['currency_code']));
        $bookingDate = (string) ($data['booking_date'] ?? now()->toDateString());
        $foreignAmount = round((float) $data['foreign_amount'], 4);
        $bookingRate = isset($data['booking_rate']) && (float) $data['booking_rate'] > 0
            ? round((float) $data['booking_rate'], 6)
            : $this->fxService->resolveLatestRate($tenantId, $currency, 'IDR', $bookingDate);

        if ($bookingRate === null || $bookingRate <= 0) {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'error' => 'EXCHANGE_RATE_NOT_FOUND',
                    'message' => "No exchange rate found for {$currency}/IDR on or before {$bookingDate}.",
                ],
            ];
        }

        $bookingBase = round($foreignAmount * $bookingRate, 4);
        $id = Uuid::v7()->toRfc4122();
        $now = now();

        DB::table('fx_transactions')->insert([
            'id' => $id,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'direction' => strtoupper((string) $data['direction']),
            'reference_type' => strtoupper((string) ($data['reference_type'] ?? 'MANUAL')),
            'reference_code' => trim((string) $data['reference_code']),
            'reference_id' => $data['reference_id'] ?? null,
            'counterparty_name' => isset($data['counterparty_name']) ? trim((string) $data['counterparty_name']) : null,
            'currency_code' => $currency,
            'foreign_amount' => number_format($foreignAmount, 4, '.', ''),
            'booking_rate' => number_format($bookingRate, 6, '.', ''),
            'booking_base_amount' => number_format($bookingBase, 4, '.', ''),
            'booking_date' => $bookingDate,
            'status' => 'OPEN',
            'notes' => isset($data['notes']) ? trim((string) $data['notes']) : null,
            'created_by' => $actorId,
            'is_sample_data' => false,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return [
            'http_status' => Response::HTTP_CREATED,
            'body' => [
                'id' => $id,
                'branch_id' => $branchId,
                'direction' => strtoupper((string) $data['direction']),
                'reference_code' => trim((string) $data['reference_code']),
                'currency_code' => $currency,
                'foreign_amount' => $foreignAmount,
                'booking_rate' => $bookingRate,
                'booking_base_amount' => $bookingBase,
                'status' => 'OPEN',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function settleTransaction(string $tenantId, string $actorId, string $transactionId, array $data, ?string $idempotencyKey = null): array
    {
        return DB::transaction(function () use ($tenantId, $actorId, $transactionId, $data, $idempotencyKey): array {
            $tx = DB::table('fx_transactions')
                ->where('tenant_id', $tenantId)
                ->where('id', $transactionId)
                ->lockForUpdate()
                ->first();

            if ($tx === null) {
                return ['http_status' => Response::HTTP_NOT_FOUND, 'body' => ['error' => 'FX_TRANSACTION_NOT_FOUND', 'message' => 'FX transaction not found.']];
            }

            if ((string) $tx->status !== 'OPEN') {
                return ['http_status' => Response::HTTP_CONFLICT, 'body' => ['error' => 'FX_TRANSACTION_NOT_OPEN', 'message' => 'FX transaction is already settled or cancelled.']];
            }

            $settlementDate = Carbon::parse((string) ($data['settlement_date'] ?? now()->toDateString()));
            $settlementRate = isset($data['settlement_rate']) && (float) $data['settlement_rate'] > 0
                ? round((float) $data['settlement_rate'], 6)
                : $this->fxService->resolveLatestRate($tenantId, (string) $tx->currency_code, 'IDR', $settlementDate->toDateString());

            if ($settlementRate === null || $settlementRate <= 0) {
                return ['http_status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'body' => ['error' => 'EXCHANGE_RATE_NOT_FOUND', 'message' => 'Settlement exchange rate not found.']];
            }

            $foreignAmount = (float) $tx->foreign_amount;
            $bookingBase = (float) $tx->booking_base_amount;
            $settlementBase = round($foreignAmount * $settlementRate, 4);
            $dir = strtoupper((string) $tx->direction);
            $realized = $dir === 'AR'
                ? round($settlementBase - $bookingBase, 4)
                : round($bookingBase - $settlementBase, 4);

            $journal = $this->fxService->postRealizedSettlement(
                tenantId: $tenantId,
                branchId: (string) $tx->branch_id,
                actorId: $actorId,
                fxTransactionId: $transactionId,
                direction: $dir,
                referenceCode: (string) $tx->reference_code,
                currencyCode: (string) $tx->currency_code,
                foreignAmount: $foreignAmount,
                bookingBaseAmount: $bookingBase,
                settlementBaseAmount: $settlementBase,
                settlementRate: $settlementRate,
                postingDate: $settlementDate,
                idempotencyKey: $idempotencyKey,
            );

            DB::table('fx_transactions')
                ->where('tenant_id', $tenantId)
                ->where('id', $transactionId)
                ->update([
                    'settlement_rate' => number_format($settlementRate, 6, '.', ''),
                    'settlement_base_amount' => number_format($settlementBase, 4, '.', ''),
                    'settled_at' => $settlementDate,
                    'realized_gain_loss_idr' => number_format($realized, 4, '.', ''),
                    'settlement_journal_entry_id' => $journal->id,
                    'status' => 'SETTLED',
                    'updated_at' => now(),
                ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenantId,
                branchId: (string) $tx->branch_id,
                actorId: $actorId,
                eventType: 'FINANCE_FX_SETTLED',
                targetType: 'fx_transactions',
                targetId: $transactionId,
                auditMetadata: ['realized_gain_loss_idr' => $realized, 'journal_entry_id' => $journal->id],
            );

            return [
                'http_status' => Response::HTTP_OK,
                'body' => [
                    'id' => $transactionId,
                    'status' => 'SETTLED',
                    'settlement_rate' => $settlementRate,
                    'settlement_base_amount' => $settlementBase,
                    'realized_gain_loss_idr' => $realized,
                    'journal_entry_id' => $journal->id,
                    'journal_number' => $journal->journal_number,
                ],
            ];
        });
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listRevaluationRuns(string $tenantId, ?string $branchId = null): array
    {
        $query = DB::table('fx_revaluation_runs as r')
            ->leftJoin('branches as b', 'b.id', '=', 'r.branch_id')
            ->where('r.tenant_id', $tenantId)
            ->select(['r.*', 'b.name as branch_name']);

        if ($branchId !== null && $branchId !== '') {
            $query->where('r.branch_id', $branchId);
        }

        return $query
            ->orderByDesc('r.as_of_date')
            ->orderByDesc('r.id')
            ->limit(100)
            ->get()
            ->map(static fn (object $r): array => [
                'id' => (string) $r->id,
                'branch_id' => (string) $r->branch_id,
                'branch_name' => $r->branch_name !== null ? (string) $r->branch_name : null,
                'as_of_date' => (string) $r->as_of_date,
                'currency_code' => (string) $r->currency_code,
                'closing_rate' => (float) $r->closing_rate,
                'open_positions_count' => (int) $r->open_positions_count,
                'open_foreign_net' => (float) $r->open_foreign_net,
                'unrealized_gain_loss_idr' => (float) $r->unrealized_gain_loss_idr,
                'journal_entry_id' => $r->journal_entry_id !== null ? (string) $r->journal_entry_id : null,
                'notes' => $r->notes !== null ? (string) $r->notes : null,
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function runRevaluation(string $tenantId, string $actorId, array $data, ?string $idempotencyKey = null): array
    {
        return DB::transaction(function () use ($tenantId, $actorId, $data, $idempotencyKey): array {
            $branchId = (string) $data['branch_id'];
            $currency = strtoupper(trim((string) $data['currency_code']));
            $asOfDate = Carbon::parse((string) ($data['as_of_date'] ?? now()->toDateString()));
            $closingRate = isset($data['closing_rate']) && (float) $data['closing_rate'] > 0
                ? round((float) $data['closing_rate'], 6)
                : $this->fxService->resolveLatestRate($tenantId, $currency, 'IDR', $asOfDate->toDateString());

            if ($closingRate === null || $closingRate <= 0) {
                return ['http_status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'body' => ['error' => 'EXCHANGE_RATE_NOT_FOUND', 'message' => 'Closing exchange rate not found.']];
            }

            $positions = DB::table('fx_transactions')
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->where('currency_code', $currency)
                ->where('status', 'OPEN')
                ->where('booking_date', '<=', $asOfDate->toDateString())
                ->lockForUpdate()
                ->get();

            $arDelta = 0.0;
            $apDelta = 0.0;
            $openForeignNet = 0.0;

            foreach ($positions as $pos) {
                $foreign = (float) $pos->foreign_amount;
                $bookingBase = (float) $pos->booking_base_amount;
                $revaluedBase = round($foreign * $closingRate, 4);

                if (strtoupper((string) $pos->direction) === 'AR') {
                    $arDelta += round($revaluedBase - $bookingBase, 4);
                    $openForeignNet += $foreign;
                } else {
                    $apDelta += round($bookingBase - $revaluedBase, 4);
                    $openForeignNet -= $foreign;
                }
            }

            $unrealizedTotal = round($arDelta + $apDelta, 4);
            $runId = Uuid::v7()->toRfc4122();

            $journal = $this->fxService->postUnrealizedRevaluation(
                tenantId: $tenantId,
                branchId: $branchId,
                actorId: $actorId,
                runId: $runId,
                currencyCode: $currency,
                closingRate: $closingRate,
                arUnrealizedDelta: round($arDelta, 4),
                apUnrealizedDelta: round($apDelta, 4),
                asOfDate: $asOfDate,
                idempotencyKey: $idempotencyKey,
            );

            DB::table('fx_revaluation_runs')->insert([
                'id' => $runId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'as_of_date' => $asOfDate->toDateString(),
                'currency_code' => $currency,
                'closing_rate' => number_format($closingRate, 6, '.', ''),
                'open_positions_count' => $positions->count(),
                'open_foreign_net' => number_format($openForeignNet, 4, '.', ''),
                'unrealized_gain_loss_idr' => number_format($unrealizedTotal, 4, '.', ''),
                'journal_entry_id' => $journal?->id,
                'notes' => isset($data['notes']) ? trim((string) $data['notes']) : null,
                'created_by' => $actorId,
                'is_sample_data' => false,
                'created_at' => now(),
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenantId,
                branchId: $branchId,
                actorId: $actorId,
                eventType: 'FINANCE_FX_REVALUATION_RUN',
                targetType: 'fx_revaluation_runs',
                targetId: $runId,
                auditMetadata: ['currency_code' => $currency, 'unrealized_gain_loss_idr' => $unrealizedTotal, 'journal_entry_id' => $journal?->id],
            );

            return [
                'http_status' => Response::HTTP_CREATED,
                'body' => [
                    'id' => $runId,
                    'branch_id' => $branchId,
                    'as_of_date' => $asOfDate->toDateString(),
                    'currency_code' => $currency,
                    'closing_rate' => $closingRate,
                    'open_positions_count' => $positions->count(),
                    'open_foreign_net' => round($openForeignNet, 4),
                    'unrealized_gain_loss_idr' => $unrealizedTotal,
                    'journal_entry_id' => $journal?->id,
                    'journal_number' => $journal?->journal_number,
                ],
            ];
        });
    }
}
