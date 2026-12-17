<?php

declare(strict_types=1);

namespace App\Actions\Crm;

use App\Models\Tenant;
use App\Models\User;
use App\Services\Crm\LoyaltyAccountingService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages customer loyalty accounts, point earn/redeem/adjust mutations, automatic tier upgrades, and ledger reads.
 */
final class ManageLoyaltyAccountAction
{
    public function __construct(
        private readonly LoyaltyAccountingService $accounting,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listAccounts(Tenant $tenant, ?string $search = null): array
    {
        $query = DB::table('crm_loyalty_accounts as a')
            ->join('customers as c', 'c.id', '=', 'a.customer_id')
            ->leftJoin('crm_loyalty_tiers as t', 't.id', '=', 'a.tier_id')
            ->where('a.tenant_id', $tenant->id)
            ->select([
                'a.id',
                'a.customer_id',
                'c.code as customer_code',
                'c.name as customer_name',
                'c.phone_number as customer_phone',
                'a.tier_id',
                't.code as tier_code',
                't.name as tier_name',
                't.point_value_idr as tier_point_value_idr',
                'a.points_balance',
                'a.lifetime_points_earned',
                'a.lifetime_points_redeemed',
                'a.lifetime_spend',
                'a.status',
                'a.last_activity_at',
            ]);

        if ($search !== null && trim($search) !== '') {
            $term = '%'.trim($search).'%';
            $query->where(static function ($sub) use ($term): void {
                $sub->where('c.name', 'ilike', $term)
                    ->orWhere('c.code', 'ilike', $term)
                    ->orWhere('c.phone_number', 'ilike', $term);
            });
        }

        return $query->orderByDesc('a.points_balance')
            ->limit(100)
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'customer_id' => (string) $row->customer_id,
                'customer_code' => (string) $row->customer_code,
                'customer_name' => (string) $row->customer_name,
                'customer_phone' => $row->customer_phone !== null ? (string) $row->customer_phone : null,
                'tier_id' => $row->tier_id !== null ? (string) $row->tier_id : null,
                'tier_code' => $row->tier_code !== null ? (string) $row->tier_code : null,
                'tier_name' => $row->tier_name !== null ? (string) $row->tier_name : null,
                'point_value_idr' => (float) ($row->tier_point_value_idr ?? 100),
                'points_balance' => (int) $row->points_balance,
                'lifetime_points_earned' => (int) $row->lifetime_points_earned,
                'lifetime_points_redeemed' => (int) $row->lifetime_points_redeemed,
                'lifetime_spend' => (float) $row->lifetime_spend,
                'status' => (string) $row->status,
                'last_activity_at' => $row->last_activity_at !== null ? (string) $row->last_activity_at : null,
            ])
            ->values()
            ->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listLedger(Tenant $tenant, ?string $customerId = null): array
    {
        return DB::table('crm_loyalty_ledger as l')
            ->join('customers as c', 'c.id', '=', 'l.customer_id')
            ->where('l.tenant_id', $tenant->id)
            ->when($customerId !== null && $customerId !== '', static fn ($q) => $q->where('l.customer_id', $customerId))
            ->select([
                'l.id',
                'l.customer_id',
                'c.name as customer_name',
                'l.branch_id',
                'l.entry_type',
                'l.points_delta',
                'l.balance_after',
                'l.monetary_value',
                'l.source_type',
                'l.source_id',
                'l.journal_entry_id',
                'l.notes',
                'l.expires_at',
                'l.created_at',
            ])
            ->orderByDesc('l.created_at')
            ->limit(100)
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'customer_id' => (string) $row->customer_id,
                'customer_name' => (string) $row->customer_name,
                'branch_id' => $row->branch_id !== null ? (string) $row->branch_id : null,
                'entry_type' => (string) $row->entry_type,
                'points_delta' => (int) $row->points_delta,
                'balance_after' => (int) $row->balance_after,
                'monetary_value' => (float) $row->monetary_value,
                'source_type' => (string) $row->source_type,
                'source_id' => $row->source_id !== null ? (string) $row->source_id : null,
                'journal_entry_id' => $row->journal_entry_id !== null ? (string) $row->journal_entry_id : null,
                'notes' => $row->notes !== null ? (string) $row->notes : null,
                'expires_at' => $row->expires_at !== null ? (string) $row->expires_at : null,
                'created_at' => (string) $row->created_at,
            ])
            ->values()
            ->all();
    }

    /**
     * Previews a point redemption without mutating state (used for pre-validation during POS/Invoice commit).
     *
     * @return array{ok: true, points: int, point_value_idr: float, monetary_value: float}|array{ok: false, status: int, error: string, message: string}
     */
    public function previewRedemption(string $tenantId, string $customerId, int $points): array
    {
        if ($points <= 0) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_POINTS', 'message' => 'Redeemed points must be greater than zero.'];
        }

        $account = DB::table('crm_loyalty_accounts')
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->first();

        if ($account === null) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INSUFFICIENT_LOYALTY_POINTS', 'message' => 'Customer does not have an active loyalty points balance.'];
        }
        if ($account->status === 'FROZEN') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'LOYALTY_ACCOUNT_FROZEN', 'message' => 'Loyalty account is frozen.'];
        }
        if ((int) $account->points_balance < $points) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INSUFFICIENT_LOYALTY_POINTS', 'message' => 'Customer does not have enough loyalty points.'];
        }

        $tier = $account->tier_id !== null
            ? DB::table('crm_loyalty_tiers')->where('tenant_id', $tenantId)->where('id', $account->tier_id)->first()
            : null;
        $pointValueIdr = (float) ($tier->point_value_idr ?? 100.0);

        return [
            'ok' => true,
            'points' => $points,
            'point_value_idr' => $pointValueIdr,
            'monetary_value' => round($points * $pointValueIdr, 4),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, account: array<string, mixed>, ledger_entry: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function mutatePoints(Tenant $tenant, User $actor, array $data): array
    {
        $customerId = (string) $data['customer_id'];
        $entryType = strtoupper((string) $data['entry_type']);
        $branchId = isset($data['branch_id']) && is_string($data['branch_id']) && $data['branch_id'] !== '' ? $data['branch_id'] : null;
        $orderAmount = round((float) ($data['order_amount'] ?? 0), 4);
        $sourceType = strtoupper((string) ($data['source_type'] ?? 'MANUAL'));
        $sourceId = isset($data['source_id']) && is_string($data['source_id']) && $data['source_id'] !== '' ? $data['source_id'] : null;
        $notes = isset($data['notes']) ? (string) $data['notes'] : null;
        $taxShortfall = round(max(0.0, (float) ($data['tax_shortfall'] ?? 0)), 4);

        $customer = DB::table('customers')
            ->where('tenant_id', $tenant->id)
            ->where('id', $customerId)
            ->first();

        if ($customer === null) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'];
        }

        return DB::transaction(function () use ($tenant, $actor, $customer, $entryType, $branchId, $orderAmount, $sourceType, $sourceId, $notes, $taxShortfall, $data): array {
            if ($sourceId !== null && in_array($sourceType, ['POS_ORDER', 'SALES_INVOICE', 'AR_RECEIPT'], true)) {
                $existingLedger = DB::table('crm_loyalty_ledger')
                    ->where('tenant_id', $tenant->id)
                    ->where('source_type', $sourceType)
                    ->where('source_id', $sourceId)
                    ->where('entry_type', $entryType)
                    ->first();
                if ($existingLedger !== null) {
                    $accounts = $this->listAccounts($tenant, (string) $customer->code);

                    return [
                        'ok' => true,
                        'account' => $accounts[0] ?? ['id' => (string) $existingLedger->loyalty_account_id, 'points_balance' => (int) $existingLedger->balance_after],
                        'ledger_entry' => [
                            'id' => (string) $existingLedger->id,
                            'entry_type' => (string) $existingLedger->entry_type,
                            'points_delta' => (int) $existingLedger->points_delta,
                            'balance_after' => (int) $existingLedger->balance_after,
                            'monetary_value' => (float) $existingLedger->monetary_value,
                            'journal_entry_id' => $existingLedger->journal_entry_id !== null ? (string) $existingLedger->journal_entry_id : null,
                        ],
                    ];
                }
            }

            $account = $this->ensureAccount($tenant->id, (string) $customer->id);
            if ($account->status === 'FROZEN') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'LOYALTY_ACCOUNT_FROZEN', 'message' => 'Loyalty account is frozen.'];
            }

            $tier = $account->tier_id !== null
                ? DB::table('crm_loyalty_tiers')->where('tenant_id', $tenant->id)->where('id', $account->tier_id)->first()
                : null;

            $earnRate = (float) ($tier->earn_rate_per_10k ?? 1.0);
            $pointValueIdr = (float) ($tier->point_value_idr ?? 100.0);

            $rawPoints = isset($data['points']) && $data['points'] !== null
                ? (int) $data['points']
                : ($entryType === 'EARN' && $orderAmount > 0 ? (int) floor(($orderAmount / 10000) * $earnRate) : 0);

            if ($rawPoints <= 0) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_POINTS', 'message' => 'Points must be greater than zero.'];
            }

            $isDebit = in_array($entryType, ['REDEEM', 'ADJUST_DEDUCT', 'EXPIRE'], true);
            $delta = $isDebit ? -$rawPoints : $rawPoints;
            $newBalance = (int) $account->points_balance + $delta;

            if ($newBalance < 0) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INSUFFICIENT_LOYALTY_POINTS', 'message' => 'Customer does not have enough loyalty points.'];
            }

            $newEarned = (int) $account->lifetime_points_earned + ($delta > 0 ? $delta : 0);
            $newRedeemed = (int) $account->lifetime_points_redeemed + ($entryType === 'REDEEM' ? $rawPoints : 0);
            $newSpend = round((float) $account->lifetime_spend + ($entryType === 'EARN' ? $orderAmount : 0.0), 4);
            $resolvedTierId = $this->resolveEligibleTierId($tenant->id, $newSpend, $newEarned) ?? ($account->tier_id !== null ? (string) $account->tier_id : null);

            $monetaryValue = round($rawPoints * $pointValueIdr, 4);
            $ledgerId = Uuid::v7()->toRfc4122();
            $journalId = null;

            if ($branchId !== null && $monetaryValue > 0.0) {
                if ($entryType === 'EARN') {
                    $journal = $this->accounting->postPointAccrual($tenant->id, $branchId, $actor->id, $ledgerId, $rawPoints, $monetaryValue, (string) $customer->name);
                    $journalId = $journal?->id;
                } elseif ($entryType === 'REDEEM') {
                    $journal = $this->accounting->postPointRedemption($tenant->id, $branchId, $actor->id, $ledgerId, $rawPoints, $monetaryValue, (string) $customer->name, null, $taxShortfall);
                    $journalId = $journal?->id;
                } elseif ($entryType === 'EXPIRE') {
                    $journal = $this->accounting->postPointExpiry($tenant->id, $branchId, $actor->id, $ledgerId, $rawPoints, $monetaryValue, (string) $customer->name);
                    $journalId = $journal?->id;
                }
            }

            $expiresAt = null;
            if (in_array($entryType, ['EARN', 'ADJUST_ADD'], true)) {
                if (! empty($data['expires_at'])) {
                    $expiresAt = \Illuminate\Support\Carbon::parse((string) $data['expires_at']);
                } elseif ($tier !== null && $tier->points_expiry_days !== null) {
                    $expiresAt = now()->addDays((int) $tier->points_expiry_days);
                }
            }

            DB::table('crm_loyalty_accounts')
                ->where('tenant_id', $tenant->id)
                ->where('id', $account->id)
                ->update([
                    'tier_id' => $resolvedTierId,
                    'points_balance' => $newBalance,
                    'lifetime_points_earned' => $newEarned,
                    'lifetime_points_redeemed' => $newRedeemed,
                    'lifetime_spend' => $newSpend,
                    'last_activity_at' => now(),
                    'updated_at' => now(),
                ]);

            DB::table('crm_loyalty_ledger')->insert([
                'id' => $ledgerId,
                'tenant_id' => $tenant->id,
                'loyalty_account_id' => $account->id,
                'customer_id' => $customer->id,
                'branch_id' => $branchId,
                'entry_type' => $entryType,
                'points_delta' => $delta,
                'balance_after' => $newBalance,
                'monetary_value' => $monetaryValue,
                'source_type' => $sourceType,
                'source_id' => $sourceId,
                'journal_entry_id' => $journalId,
                'notes' => $notes,
                'expires_at' => $expiresAt,
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branchId ?? $actor->branch_id,
                actorId: $actor->id,
                eventType: 'CRM_LOYALTY_MUTATED',
                targetType: 'CRM_LOYALTY_ACCOUNT',
                targetId: (string) $account->id,
                auditMetadata: [
                    'entry_type' => $entryType,
                    'points_delta' => $delta,
                    'balance_after' => $newBalance,
                    'tier_id' => $resolvedTierId,
                    'journal_entry_id' => $journalId,
                ],
            );

            $accounts = $this->listAccounts($tenant, (string) $customer->code);

            return [
                'ok' => true,
                'account' => $accounts[0] ?? ['id' => (string) $account->id, 'points_balance' => $newBalance, 'tier_id' => $resolvedTierId],
                'ledger_entry' => [
                    'id' => $ledgerId,
                    'entry_type' => $entryType,
                    'points_delta' => $delta,
                    'balance_after' => $newBalance,
                    'monetary_value' => $monetaryValue,
                    'journal_entry_id' => $journalId,
                ],
            ];
        });
    }

    private function ensureAccount(string $tenantId, string $customerId): object
    {
        $existing = DB::table('crm_loyalty_accounts')
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->lockForUpdate()
            ->first();

        if ($existing !== null) {
            return $existing;
        }

        $baseTierId = $this->resolveEligibleTierId($tenantId, 0.0, 0);
        $id = Uuid::v7()->toRfc4122();

        DB::table('crm_loyalty_accounts')->insert([
            'id' => $id,
            'tenant_id' => $tenantId,
            'customer_id' => $customerId,
            'tier_id' => $baseTierId,
            'points_balance' => 0,
            'lifetime_points_earned' => 0,
            'lifetime_points_redeemed' => 0,
            'lifetime_spend' => 0,
            'status' => 'ACTIVE',
            'last_activity_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return DB::table('crm_loyalty_accounts')
            ->where('tenant_id', $tenantId)
            ->where('id', $id)
            ->firstOrFail();
    }

    private function resolveEligibleTierId(string $tenantId, float $lifetimeSpend, int $lifetimePoints): ?string
    {
        $tier = DB::table('crm_loyalty_tiers')
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->where('min_lifetime_spend', '<=', $lifetimeSpend)
            ->where('min_points', '<=', $lifetimePoints)
            ->orderByDesc('min_lifetime_spend')
            ->orderByDesc('min_points')
            ->orderByDesc('sort_order')
            ->first();

        return $tier !== null ? (string) $tier->id : null;
    }
}
