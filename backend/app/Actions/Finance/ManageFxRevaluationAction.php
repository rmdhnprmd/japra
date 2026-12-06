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
 * Orchestrates foreign-currency AR/AP positions (via ManageFxPositionAction) and period-end unrealized FX revaluations.
 */
final class ManageFxRevaluationAction
{
    public function __construct(
        private readonly FxAccountingService $fxService,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ManageFxPositionAction $positionAction,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listTransactions(string $tenantId, ?string $branchId = null, ?string $status = null): array
    {
        return $this->positionAction->listTransactions($tenantId, $branchId, $status);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function createTransaction(string $tenantId, string $actorId, array $data): array
    {
        return $this->positionAction->createTransaction($tenantId, $actorId, $data);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function settleTransaction(string $tenantId, string $actorId, string $transactionId, array $data, ?string $idempotencyKey = null): array
    {
        return $this->positionAction->settleTransaction($tenantId, $actorId, $transactionId, $data, $idempotencyKey);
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
        try {
            return DB::transaction(function () use ($tenantId, $actorId, $data, $idempotencyKey): array {
                $branchId = (string) $data['branch_id'];
                $currency = strtoupper(trim((string) $data['currency_code']));
                $asOfDate = Carbon::parse((string) ($data['as_of_date'] ?? now()->toDateString()));
                $asOfDateString = $asOfDate->toDateString();
                $closingRate = isset($data['closing_rate']) && (float) $data['closing_rate'] > 0
                    ? round((float) $data['closing_rate'], 6)
                    : $this->fxService->resolveLatestRate($tenantId, $currency, 'IDR', $asOfDateString);

                if ($closingRate === null || $closingRate <= 0) {
                    return ['http_status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'body' => ['error' => 'EXCHANGE_RATE_NOT_FOUND', 'message' => 'Closing exchange rate not found.']];
                }

                // Serialize concurrent revaluation runs for the same (tenant, branch, currency, as_of_date)
                // even before the first row is inserted, preventing double-posted unrealized FX journals.
                DB::statement(
                    "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
                    ["fx_revaluation:{$tenantId}:{$branchId}:{$currency}:{$asOfDateString}"],
                );

                $existingRun = DB::table('fx_revaluation_runs')
                    ->where('tenant_id', $tenantId)
                    ->where('branch_id', $branchId)
                    ->where('currency_code', $currency)
                    ->where('as_of_date', $asOfDateString)
                    ->lockForUpdate()
                    ->first(['id', 'journal_entry_id']);

                if ($existingRun !== null) {
                    return [
                        'http_status' => Response::HTTP_CONFLICT,
                        'body' => [
                            'error' => 'FX_REVALUATION_ALREADY_RUN',
                            'message' => "FX revaluation for {$currency} on {$asOfDateString} has already been run for this branch.",
                            'existing_run_id' => (string) $existingRun->id,
                            'journal_entry_id' => $existingRun->journal_entry_id !== null ? (string) $existingRun->journal_entry_id : null,
                        ],
                    ];
                }

                $positions = DB::table('fx_transactions')
                    ->where('tenant_id', $tenantId)
                    ->where('branch_id', $branchId)
                    ->where('currency_code', $currency)
                    ->where('status', 'OPEN')
                    ->where('booking_date', '<=', $asOfDateString)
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
                    'as_of_date' => $asOfDateString,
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
                        'as_of_date' => $asOfDateString,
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
        } catch (DomainBlockException $e) {
            return [
                'http_status' => $e->httpStatus,
                'body' => $e->payload->toArray(),
            ];
        }
    }
}
