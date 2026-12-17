<?php

declare(strict_types=1);

namespace App\Actions\Crm;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages CRM vouchers/promo rules, eligibility checks, discount calculation, and redemptions.
 */
final class ManageVoucherAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function list(Tenant $tenant, ?bool $activeOnly = null): array
    {
        return DB::table('crm_vouchers as v')
            ->leftJoin('crm_loyalty_tiers as t', 't.id', '=', 'v.min_tier_id')
            ->where('v.tenant_id', $tenant->id)
            ->when($activeOnly === true, static fn ($q) => $q->where('v.is_active', true))
            ->select(['v.*', 't.name as min_tier_name'])
            ->orderByDesc('v.created_at')
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'code' => (string) $row->code,
                'name' => (string) $row->name,
                'discount_type' => (string) $row->discount_type,
                'discount_value' => (float) $row->discount_value,
                'min_order_amount' => (float) $row->min_order_amount,
                'max_discount_amount' => $row->max_discount_amount !== null ? (float) $row->max_discount_amount : null,
                'usage_limit_total' => $row->usage_limit_total !== null ? (int) $row->usage_limit_total : null,
                'usage_limit_per_customer' => $row->usage_limit_per_customer !== null ? (int) $row->usage_limit_per_customer : null,
                'used_count' => (int) $row->used_count,
                'min_tier_id' => $row->min_tier_id !== null ? (string) $row->min_tier_id : null,
                'min_tier_name' => $row->min_tier_name !== null ? (string) $row->min_tier_name : null,
                'starts_at' => $row->starts_at !== null ? (string) $row->starts_at : null,
                'ends_at' => $row->ends_at !== null ? (string) $row->ends_at : null,
                'is_active' => (bool) $row->is_active,
            ])
            ->values()
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function create(Tenant $tenant, User $actor, array $data): array
    {
        $id = Uuid::v7()->toRfc4122();
        $code = strtoupper(trim((string) $data['code']));

        DB::table('crm_vouchers')->insert([
            'id' => $id,
            'tenant_id' => $tenant->id,
            'code' => $code,
            'name' => trim((string) $data['name']),
            'discount_type' => strtoupper((string) $data['discount_type']),
            'discount_value' => round((float) $data['discount_value'], 4),
            'min_order_amount' => round((float) ($data['min_order_amount'] ?? 0), 4),
            'max_discount_amount' => isset($data['max_discount_amount']) && $data['max_discount_amount'] !== null ? round((float) $data['max_discount_amount'], 4) : null,
            'usage_limit_total' => isset($data['usage_limit_total']) && $data['usage_limit_total'] !== null ? (int) $data['usage_limit_total'] : null,
            'usage_limit_per_customer' => isset($data['usage_limit_per_customer']) && $data['usage_limit_per_customer'] !== null ? (int) $data['usage_limit_per_customer'] : null,
            'used_count' => 0,
            'min_tier_id' => $data['min_tier_id'] ?? null,
            'starts_at' => $data['starts_at'] ?? null,
            'ends_at' => $data['ends_at'] ?? null,
            'is_active' => (bool) ($data['is_active'] ?? true),
            'created_by' => $actor->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'CRM_VOUCHER_CREATED',
            targetType: 'CRM_VOUCHER',
            targetId: $id,
            auditMetadata: ['code' => $code, 'discount_type' => $data['discount_type']],
        );

        return collect($this->list($tenant))->firstWhere('id', $id) ?? ['id' => $id, 'code' => $code];
    }

    /**
     * Evaluates voucher eligibility without mutating usage counters.
     *
     * @return array{ok: true, voucher_id: string, code: string, discount_amount: float, net_amount: float}|array{ok: false, status: int, error: string, message: string}
     */
    public function validateVoucher(Tenant $tenant, string $code, float $orderAmount, ?string $customerId = null, ?CarbonInterface $referenceTime = null): array
    {
        $voucher = DB::table('crm_vouchers')
            ->where('tenant_id', $tenant->id)
            ->where('code', strtoupper(trim($code)))
            ->first();

        if ($voucher === null || ! $voucher->is_active) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'VOUCHER_NOT_FOUND', 'message' => 'Voucher not found or inactive.'];
        }

        $now = $referenceTime !== null ? Carbon::instance($referenceTime) : Carbon::now();
        if ($voucher->starts_at !== null && $now->lt(Carbon::parse((string) $voucher->starts_at))) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'VOUCHER_NOT_STARTED', 'message' => 'Voucher is not active yet.'];
        }
        if ($voucher->ends_at !== null && $now->gt(Carbon::parse((string) $voucher->ends_at))) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'VOUCHER_EXPIRED', 'message' => 'Voucher has expired.'];
        }
        if ($orderAmount < (float) $voucher->min_order_amount) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'MIN_ORDER_NOT_MET', 'message' => 'Order amount does not meet minimum voucher requirement.'];
        }
        if ($voucher->usage_limit_total !== null && (int) $voucher->used_count >= (int) $voucher->usage_limit_total) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'VOUCHER_QUOTA_EXHAUSTED', 'message' => 'Voucher total usage quota has been reached.'];
        }

        if ($voucher->usage_limit_per_customer !== null && $customerId !== null) {
            $customerUses = DB::table('crm_voucher_redemptions')
                ->where('tenant_id', $tenant->id)
                ->where('voucher_id', $voucher->id)
                ->where('customer_id', $customerId)
                ->count();
            if ($customerUses >= (int) $voucher->usage_limit_per_customer) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CUSTOMER_VOUCHER_LIMIT_REACHED', 'message' => 'Customer has reached the per-customer usage limit for this voucher.'];
            }
        }

        if ($voucher->min_tier_id !== null) {
            if ($customerId === null) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'TIER_REQUIRED', 'message' => 'Voucher requires a customer belonging to an eligible loyalty tier.'];
            }
            $requiredTier = DB::table('crm_loyalty_tiers')->where('tenant_id', $tenant->id)->where('id', $voucher->min_tier_id)->first();
            $account = DB::table('crm_loyalty_accounts as a')
                ->leftJoin('crm_loyalty_tiers as t', 't.id', '=', 'a.tier_id')
                ->where('a.tenant_id', $tenant->id)
                ->where('a.customer_id', $customerId)
                ->select(['t.sort_order', 't.min_lifetime_spend'])
                ->first();

            if ($requiredTier !== null && ($account === null || $account->min_lifetime_spend === null || (float) $account->min_lifetime_spend < (float) $requiredTier->min_lifetime_spend)) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'LOYALTY_TIER_INSUFFICIENT', 'message' => 'Customer loyalty tier does not qualify for this voucher.'];
            }
        }

        $discount = $voucher->discount_type === 'PERCENTAGE'
            ? round($orderAmount * ((float) $voucher->discount_value / 100.0), 4)
            : round((float) $voucher->discount_value, 4);

        if ($voucher->max_discount_amount !== null) {
            $discount = min($discount, (float) $voucher->max_discount_amount);
        }
        $discount = min($discount, $orderAmount);

        return [
            'ok' => true,
            'voucher_id' => (string) $voucher->id,
            'code' => (string) $voucher->code,
            'discount_amount' => round($discount, 4),
            'net_amount' => round(max(0.0, $orderAmount - $discount), 4),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, redemption: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function redeem(Tenant $tenant, User $actor, array $data): array
    {
        $code = strtoupper(trim((string) $data['code']));
        $orderAmount = round((float) $data['order_amount'], 4);
        $customerId = isset($data['customer_id']) && is_string($data['customer_id']) && $data['customer_id'] !== '' ? $data['customer_id'] : null;
        $branchId = isset($data['branch_id']) && is_string($data['branch_id']) && $data['branch_id'] !== '' ? $data['branch_id'] : null;
        $sourceType = strtoupper((string) ($data['source_type'] ?? 'POS_ORDER'));
        $sourceId = isset($data['source_id']) && is_string($data['source_id']) && $data['source_id'] !== '' ? $data['source_id'] : null;
        $referenceTime = ($data['reference_time'] ?? null) instanceof CarbonInterface ? $data['reference_time'] : null;

        return DB::transaction(function () use ($tenant, $actor, $code, $orderAmount, $customerId, $branchId, $sourceType, $sourceId, $referenceTime): array {
            if ($sourceId !== null && in_array($sourceType, ['POS_ORDER', 'SALES_INVOICE'], true)) {
                $existing = DB::table('crm_voucher_redemptions as r')
                    ->join('crm_vouchers as v', 'v.id', '=', 'r.voucher_id')
                    ->where('r.tenant_id', $tenant->id)
                    ->where('r.source_type', $sourceType)
                    ->where('r.source_id', $sourceId)
                    ->select(['r.*', 'v.code'])
                    ->first();
                if ($existing !== null) {
                    return [
                        'ok' => true,
                        'redemption' => [
                            'id' => (string) $existing->id,
                            'voucher_id' => (string) $existing->voucher_id,
                            'code' => (string) $existing->code,
                            'order_amount' => (float) $existing->order_amount,
                            'discount_applied' => (float) $existing->discount_applied,
                            'net_amount' => round(max(0.0, (float) $existing->order_amount - (float) $existing->discount_applied), 4),
                        ],
                    ];
                }
            }

            $check = $this->validateVoucher($tenant, $code, $orderAmount, $customerId, $referenceTime);
            if (! $check['ok']) {
                return $check;
            }

            $redemptionId = Uuid::v7()->toRfc4122();
            DB::table('crm_voucher_redemptions')->insert([
                'id' => $redemptionId,
                'tenant_id' => $tenant->id,
                'voucher_id' => $check['voucher_id'],
                'customer_id' => $customerId,
                'branch_id' => $branchId,
                'source_type' => $sourceType,
                'source_id' => $sourceId,
                'order_amount' => $orderAmount,
                'discount_applied' => $check['discount_amount'],
                'redeemed_by' => $actor->id,
                'redeemed_at' => now(),
                'created_at' => now(),
            ]);

            DB::table('crm_vouchers')
                ->where('tenant_id', $tenant->id)
                ->where('id', $check['voucher_id'])
                ->increment('used_count', 1, ['updated_at' => now()]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branchId ?? $actor->branch_id,
                actorId: $actor->id,
                eventType: 'CRM_VOUCHER_REDEEMED',
                targetType: 'CRM_VOUCHER_REDEMPTION',
                targetId: $redemptionId,
                auditMetadata: [
                    'code' => $check['code'],
                    'order_amount' => $orderAmount,
                    'discount_applied' => $check['discount_amount'],
                ],
            );

            return [
                'ok' => true,
                'redemption' => [
                    'id' => $redemptionId,
                    'voucher_id' => $check['voucher_id'],
                    'code' => $check['code'],
                    'order_amount' => $orderAmount,
                    'discount_applied' => $check['discount_amount'],
                    'net_amount' => $check['net_amount'],
                ],
            ];
        });
    }
}
