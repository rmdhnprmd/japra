<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Exceptions\DomainBlockException;
use App\Services\Finance\FxAccountingService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages foreign-currency AR/AP open positions and realized FX settlements.
 */
final class ManageFxPositionAction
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
        try {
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
        } catch (DomainBlockException $e) {
            return [
                'http_status' => $e->httpStatus,
                'body' => $e->payload->toArray(),
            ];
        }
    }
}
