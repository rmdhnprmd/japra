<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\PosPaymentChannel;
use App\Models\PosSettlementBatch;
use App\Models\PosSettlementBatchItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Reconciles daily non-cash POS Z-Report totals (EDC Debit/Credit, QRIS, Transfer) across shifts
 * against bank/Xendit settlement figures, posting Bank receipt + MDR Expense + Clearing release to GL
 * under strict anti-self-approval SoD.
 */
final class ManagePosSettlementAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{batches: list<array<string, mixed>>, unsettled_summary: list<array<string, mixed>>}
     */
    public function listBatchesAndUnsettled(Tenant $tenant, ?Branch $branch): array
    {
        $batches = PosSettlementBatch::query()
            ->with([
                'branch:id,code,name',
                'channel:id,code,name,payment_method,card_type,bank_name,mdr_rate_pct',
                'settlementCoa:id,code,name',
                'journalEntry:id,journal_number,posting_date',
                'creator:id,full_name',
                'poster:id,full_name',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('settlement_date')
            ->orderByDesc('created_at')
            ->limit(60)
            ->get()
            ->map(fn (PosSettlementBatch $b): array => $this->serializeBatch($b))
            ->values()
            ->all();

        $unsettledRows = DB::table('pos_order_payments as pop')
            ->join('pos_orders as po', 'po.id', '=', 'pop.pos_order_id')
            ->leftJoin('pos_payment_channels as ppc', 'ppc.id', '=', 'pop.pos_payment_channel_id')
            ->leftJoin('branches as b', 'b.id', '=', 'pop.branch_id')
            ->where('pop.tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('pop.branch_id', $branch->id))
            ->where('pop.payment_method', '!=', 'CASH')
            ->whereNotExists(static function ($sub) use ($tenant): void {
                $sub->selectRaw('1')
                    ->from('pos_settlement_batch_items as sbi')
                    ->whereColumn('sbi.pos_order_payment_id', 'pop.id')
                    ->where('sbi.tenant_id', $tenant->id);
            })
            ->whereNotExists(static function ($sub) use ($tenant): void {
                $sub->selectRaw('1')
                    ->from('pos_voids as pv')
                    ->whereColumn('pv.pos_order_id', 'pop.pos_order_id')
                    ->where('pv.tenant_id', $tenant->id);
            })
            ->groupBy([
                'pop.branch_id',
                'b.name',
                'pop.pos_payment_channel_id',
                'ppc.code',
                'ppc.name',
                'ppc.bank_name',
                'pop.payment_method',
                'pop.card_type',
                'ppc.mdr_rate_pct',
            ])
            ->selectRaw('
                pop.branch_id,
                b.name as branch_name,
                pop.pos_payment_channel_id,
                ppc.code as channel_code,
                ppc.name as channel_name,
                ppc.bank_name,
                pop.payment_method,
                pop.card_type,
                COALESCE(ppc.mdr_rate_pct, 0) as mdr_rate_pct,
                COUNT(*) as payment_count,
                SUM(pop.amount) as gross_amount,
                SUM(pop.mdr_amount) as expected_mdr_amount,
                MIN(po.posting_date) as earliest_date,
                MAX(po.posting_date) as latest_date
            ')
            ->orderBy('b.name')
            ->orderBy('ppc.name')
            ->get()
            ->map(static fn (object $row): array => [
                'branch_id' => (string) $row->branch_id,
                'branch_name' => $row->branch_name !== null ? (string) $row->branch_name : null,
                'pos_payment_channel_id' => $row->pos_payment_channel_id !== null ? (string) $row->pos_payment_channel_id : null,
                'channel_code' => $row->channel_code !== null ? (string) $row->channel_code : null,
                'channel_name' => $row->channel_name !== null ? (string) $row->channel_name : $row->payment_method,
                'bank_name' => $row->bank_name !== null ? (string) $row->bank_name : null,
                'payment_method' => (string) $row->payment_method,
                'card_type' => $row->card_type !== null ? (string) $row->card_type : null,
                'mdr_rate_pct' => (float) $row->mdr_rate_pct,
                'payment_count' => (int) $row->payment_count,
                'gross_amount' => round((float) $row->gross_amount, 4),
                'expected_mdr_amount' => round((float) $row->expected_mdr_amount, 4),
                'earliest_date' => (string) $row->earliest_date,
                'latest_date' => (string) $row->latest_date,
            ])
            ->values()
            ->all();

        return [
            'batches' => $batches,
            'unsettled_summary' => $unsettledRows,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, batch: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function createBatch(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $channel = PosPaymentChannel::query()
            ->where('tenant_id', $tenant->id)
            ->find((string) $data['pos_payment_channel_id']);

        if (! $channel instanceof PosPaymentChannel) {
            return $this->fail(Response::HTTP_NOT_FOUND, 'CHANNEL_NOT_FOUND', 'Selected POS payment channel was not found.');
        }

        if ($channel->branch_id !== null && $channel->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($branch->id, $channel->branch_id),
            ];
        }

        $periodFrom = Carbon::parse((string) $data['period_from'])->toDateString();
        $periodTo = Carbon::parse((string) $data['period_to'])->toDateString();
        if ($periodTo < $periodFrom) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_PERIOD_RANGE', 'Period end date cannot be earlier than period start date.');
        }

        $settlementDate = isset($data['settlement_date']) && $data['settlement_date'] !== ''
            ? Carbon::parse((string) $data['settlement_date'])->toDateString()
            : now($branch->timezone ?: 'Asia/Jakarta')->toDateString();

        $settlementCoaId = isset($data['settlement_coa_id']) && is_string($data['settlement_coa_id']) && trim($data['settlement_coa_id']) !== ''
            ? trim($data['settlement_coa_id'])
            : ($channel->settlement_coa_id ?: $this->coaCatalog->ensureAccount($tenant->id, SystemCoaCatalog::BANK)->id);

        if (! ChartOfAccount::query()->where('tenant_id', $tenant->id)->where('is_active', true)->where('id', $settlementCoaId)->exists()) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_SETTLEMENT_COA', 'Settlement Bank COA was not found or is inactive.');
        }

        $settledBankAmount = round((float) $data['settled_bank_amount'], 4);
        if ($settledBankAmount < 0.0) {
            return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_SETTLED_AMOUNT', 'Settled bank amount cannot be negative.');
        }

        return DB::transaction(function () use (
            $tenant,
            $branch,
            $actor,
            $channel,
            $periodFrom,
            $periodTo,
            $settlementDate,
            $settlementCoaId,
            $settledBankAmount,
            $data,
            $ipAddress,
        ): array {
            PosPaymentChannel::query()
                ->where('tenant_id', $tenant->id)
                ->where('id', $channel->id)
                ->lockForUpdate()
                ->first();

            $payments = DB::table('pos_order_payments as pop')
                ->join('pos_orders as po', 'po.id', '=', 'pop.pos_order_id')
                ->where('pop.tenant_id', $tenant->id)
                ->where('pop.branch_id', $branch->id)
                ->where('pop.pos_payment_channel_id', $channel->id)
                ->whereDate('po.posting_date', '>=', $periodFrom)
                ->whereDate('po.posting_date', '<=', $periodTo)
                ->whereNotExists(static function ($sub) use ($tenant): void {
                    $sub->selectRaw('1')
                        ->from('pos_settlement_batch_items as sbi')
                        ->whereColumn('sbi.pos_order_payment_id', 'pop.id')
                        ->where('sbi.tenant_id', $tenant->id);
                })
                ->whereNotExists(static function ($sub) use ($tenant): void {
                    $sub->selectRaw('1')
                        ->from('pos_voids as pv')
                        ->whereColumn('pv.pos_order_id', 'pop.pos_order_id')
                        ->where('pv.tenant_id', $tenant->id);
                })
                ->get(['pop.id', 'pop.amount', 'pop.mdr_amount']);

            if ($payments->isEmpty()) {
                return $this->fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'NO_UNSETTLED_PAYMENTS',
                    'No unsettled non-voided POS payments found for this channel in the selected date range.',
                );
            }

            $grossAmount = round((float) $payments->sum(static fn (object $p): float => (float) $p->amount), 4);
            $expectedMdr = round((float) $payments->sum(static fn (object $p): float => (float) $p->mdr_amount), 4);

            $actualMdr = array_key_exists('actual_mdr_amount', $data) && $data['actual_mdr_amount'] !== null && $data['actual_mdr_amount'] !== ''
                ? round((float) $data['actual_mdr_amount'], 4)
                : max(0.0, round($grossAmount - $settledBankAmount, 4));

            if ($actualMdr < 0.0) {
                return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_MDR_AMOUNT', 'Actual MDR amount cannot be negative.');
            }

            $variance = round($grossAmount - $settledBankAmount - $actualMdr, 4);
            $batchId = Uuid::v7()->toRfc4122();
            $settlementNumber = $this->numberGenerator->next($tenant->id, 'pos_settlement_batches', 'settlement_number', 'STL');

            $batch = PosSettlementBatch::create([
                'id' => $batchId,
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'pos_payment_channel_id' => $channel->id,
                'settlement_number' => $settlementNumber,
                'settlement_date' => $settlementDate,
                'period_from' => $periodFrom,
                'period_to' => $periodTo,
                'settlement_coa_id' => $settlementCoaId,
                'gross_zreport_amount' => number_format($grossAmount, 4, '.', ''),
                'expected_mdr_amount' => number_format($expectedMdr, 4, '.', ''),
                'settled_bank_amount' => number_format($settledBankAmount, 4, '.', ''),
                'actual_mdr_amount' => number_format($actualMdr, 4, '.', ''),
                'variance_amount' => number_format($variance, 4, '.', ''),
                'status' => 'DRAFT',
                'bank_reference' => isset($data['bank_reference']) && trim((string) $data['bank_reference']) !== '' ? trim((string) $data['bank_reference']) : null,
                'notes' => isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null,
                'order_payment_count' => $payments->count(),
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            foreach ($payments as $p) {
                PosSettlementBatchItem::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'pos_settlement_batch_id' => $batch->id,
                    'pos_order_payment_id' => (string) $p->id,
                    'gross_amount' => number_format((float) $p->amount, 4, '.', ''),
                    'expected_mdr_amount' => number_format((float) $p->mdr_amount, 4, '.', ''),
                    'is_sample_data' => false,
                ]);
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'POS_SETTLEMENT_BATCH_CREATED',
                targetType: 'pos_settlement_batch',
                targetId: $batch->id,
                auditMetadata: [
                    'settlement_number' => $settlementNumber,
                    'channel_code' => $channel->code,
                    'gross_zreport_amount' => $grossAmount,
                    'settled_bank_amount' => $settledBankAmount,
                    'actual_mdr_amount' => $actualMdr,
                    'variance_amount' => $variance,
                    'payment_count' => $payments->count(),
                ],
                ipAddress: $ipAddress,
            );

            $fresh = $batch->fresh([
                'branch:id,code,name',
                'channel:id,code,name,payment_method,card_type,bank_name,mdr_rate_pct',
                'settlementCoa:id,code,name',
                'journalEntry:id,journal_number,posting_date',
                'creator:id,full_name',
                'poster:id,full_name',
            ]);

            return ['ok' => true, 'batch' => $this->serializeBatch($fresh ?? $batch)];
        });
    }

    /**
     * Posts a DRAFT POS settlement batch to the General Ledger (anti-self-approval enforced).
     *
     * @return array{ok: true, batch: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function postBatch(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosSettlementBatch $batch,
        ?string $ipAddress = null,
    ): array {
        if ($batch->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($branch->id, $batch->branch_id),
            ];
        }

        $selfBlock = $this->sodEngine->selfApprovalGuard($batch->created_by, $actor->id);
        if ($selfBlock !== null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $selfBlock,
            ];
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $batch, $ipAddress): array {
            $locked = PosSettlementBatch::query()
                ->where('tenant_id', $tenant->id)
                ->with(['channel', 'items.orderPayment'])
                ->lockForUpdate()
                ->find($batch->id);

            if (! $locked instanceof PosSettlementBatch) {
                return $this->fail(Response::HTTP_NOT_FOUND, 'SETTLEMENT_BATCH_NOT_FOUND', 'Settlement batch not found.');
            }

            if ($locked->status !== 'DRAFT') {
                return $this->fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'SETTLEMENT_ALREADY_PROCESSED',
                    "Settlement batch {$locked->settlement_number} is already {$locked->status}.",
                );
            }

            $channel = $locked->channel;
            if (! $channel instanceof PosPaymentChannel) {
                return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CHANNEL_NOT_FOUND', 'Associated payment channel no longer exists.');
            }

            $prebookedMdr = 0.0;
            foreach ($locked->items as $item) {
                if ($item->orderPayment?->is_mdr_booked_at_sale) {
                    $prebookedMdr += (float) $item->orderPayment->mdr_amount;
                }
            }
            $prebookedMdr = round($prebookedMdr, 4);

            $gross = round((float) $locked->gross_zreport_amount, 4);
            $settled = round((float) $locked->settled_bank_amount, 4);
            $actualMdr = round((float) $locked->actual_mdr_amount, 4);

            $clearingRelease = round(max(0.0, $gross - $prebookedMdr), 4);
            $mdrDelta = round($actualMdr - $prebookedMdr, 4);
            $variance = round($clearingRelease - $settled - $mdrDelta, 4);

            $mdrCoaId = $channel->mdr_expense_coa_id
                ?: $this->coaCatalog->ensureAccount($tenant->id, SystemCoaCatalog::BANK_ADMIN_EXPENSE)->id;

            $journalLines = [];
            if ($settled > 0.0001) {
                $journalLines[] = [
                    'coa_id' => $locked->settlement_coa_id,
                    'debit' => $settled,
                    'memo' => "POS Settlement {$locked->settlement_number} ({$channel->name})",
                ];
            }
            if ($mdrDelta > 0.0001) {
                $journalLines[] = [
                    'coa_id' => $mdrCoaId,
                    'debit' => $mdrDelta,
                    'memo' => "MDR & Bank Admin Fee {$channel->name} ({$locked->settlement_number})",
                ];
            } elseif ($mdrDelta < -0.0001) {
                $journalLines[] = [
                    'coa_id' => $mdrCoaId,
                    'credit' => abs($mdrDelta),
                    'memo' => "MDR Fee Adjustment {$channel->name} ({$locked->settlement_number})",
                ];
            }
            if ($variance > 0.0001) {
                $journalLines[] = [
                    'coa_id' => $mdrCoaId,
                    'debit' => $variance,
                    'memo' => "Settlement Shortfall / Bank Fee Variance ({$locked->settlement_number})",
                ];
            } elseif ($variance < -0.0001) {
                $journalLines[] = [
                    'coa_code' => SystemCoaCatalog::OTHER_INCOME,
                    'credit' => abs($variance),
                    'memo' => "Settlement Surplus Variance ({$locked->settlement_number})",
                ];
            }
            if ($clearingRelease > 0.0001) {
                $journalLines[] = [
                    'coa_id' => $channel->clearing_coa_id,
                    'credit' => $clearingRelease,
                    'memo' => "Release POS Clearing {$channel->name} ({$locked->settlement_number})",
                ];
            }

            $journalId = null;
            $needsJournal = $channel->clearing_coa_id !== $locked->settlement_coa_id
                || abs($mdrDelta) > 0.0001
                || abs($variance) > 0.0001;

            if ($needsJournal && count($journalLines) >= 2) {
                $je = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'POS_SETTLEMENT',
                    sourceId: $locked->id,
                    description: "POS Settlement {$locked->settlement_number} ({$channel->name})",
                    lines: $journalLines,
                    postingDate: $locked->settlement_date ?? now(),
                    idempotencyKey: $locked->id,
                );
                $journalId = $je->id;
            }

            $locked->forceFill([
                'status' => 'POSTED',
                'journal_entry_id' => $journalId,
                'posted_by' => $actor->id,
                'posted_at' => now(),
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'POS_SETTLEMENT_BATCH_POSTED',
                targetType: 'pos_settlement_batch',
                targetId: $locked->id,
                auditMetadata: [
                    'settlement_number' => $locked->settlement_number,
                    'channel_code' => $channel->code,
                    'gross_zreport_amount' => $gross,
                    'settled_bank_amount' => $settled,
                    'actual_mdr_amount' => $actualMdr,
                    'variance_amount' => $variance,
                    'journal_entry_id' => $journalId,
                ],
                ipAddress: $ipAddress,
            );

            $fresh = $locked->fresh([
                'branch:id,code,name',
                'channel:id,code,name,payment_method,card_type,bank_name,mdr_rate_pct',
                'settlementCoa:id,code,name',
                'journalEntry:id,journal_number,posting_date',
                'creator:id,full_name',
                'poster:id,full_name',
            ]);

            return ['ok' => true, 'batch' => $this->serializeBatch($fresh ?? $locked)];
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeBatch(PosSettlementBatch $b): array
    {
        return [
            'id' => $b->id,
            'branch_id' => $b->branch_id,
            'branch_name' => $b->branch?->name,
            'pos_payment_channel_id' => $b->pos_payment_channel_id,
            'channel_code' => $b->channel?->code,
            'channel_name' => $b->channel?->name,
            'payment_method' => $b->channel?->payment_method,
            'card_type' => $b->channel?->card_type,
            'bank_name' => $b->channel?->bank_name,
            'settlement_number' => $b->settlement_number,
            'settlement_date' => $b->settlement_date?->toDateString(),
            'period_from' => $b->period_from?->toDateString(),
            'period_to' => $b->period_to?->toDateString(),
            'settlement_coa_id' => $b->settlement_coa_id,
            'settlement_coa_code' => $b->settlementCoa?->code,
            'settlement_coa_name' => $b->settlementCoa?->name,
            'gross_zreport_amount' => (float) $b->gross_zreport_amount,
            'expected_mdr_amount' => (float) $b->expected_mdr_amount,
            'settled_bank_amount' => (float) $b->settled_bank_amount,
            'actual_mdr_amount' => (float) $b->actual_mdr_amount,
            'variance_amount' => (float) $b->variance_amount,
            'status' => $b->status,
            'bank_reference' => $b->bank_reference,
            'notes' => $b->notes,
            'order_payment_count' => (int) $b->order_payment_count,
            'journal_entry_id' => $b->journal_entry_id,
            'journal_number' => $b->journalEntry?->journal_number,
            'created_by' => $b->created_by,
            'created_by_name' => $b->creator?->full_name,
            'posted_by' => $b->posted_by,
            'posted_by_name' => $b->poster?->full_name,
            'posted_at' => $b->posted_at?->toIso8601String(),
        ];
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    private function fail(int $status, string $error, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $error, 'message' => $message];
    }
}
