<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosOrder;
use App\Models\PosRefund;
use App\Models\Tenant;
use Illuminate\Database\Eloquent\Collection;
use Symfony\Component\Uid\Uuid;

final class PosOrderQueryService
{
    /** @return list<array<string, mixed>> */
    public function listOrders(Tenant $tenant, ?Branch $branch, ?string $shiftId, string $search): array
    {
        $orders = PosOrder::query()
            ->with([
                'branch:id,code,name',
                'shift:id,shift_number,status,is_cover_shift',
                'cashier:id,full_name,staff_id',
                'customer:id,code,name',
                'lines.product:id,sku,name',
                'payments.channel:id,code,name,bank_name,card_type',
                'voidRecord',
                'refunds',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($shiftId !== null && Uuid::isValid($shiftId), static fn ($q) => $q->where('pos_shift_id', $shiftId))
            ->when($search !== '', static fn ($q) => $q->where('receipt_number', 'ilike', "%{$search}%"))
            ->orderByDesc('transaction_timestamp')
            ->limit(100)
            ->get();

        return $orders->map(static function (PosOrder $o): array {
            $snap = is_array($o->snapshot) ? $o->snapshot : [];
            $rawType = strtoupper(trim((string) ($snap['order_type'] ?? 'DIRECT')));
            $orderType = in_array($rawType, ['DIRECT', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'], true) ? $rawType : 'DIRECT';
            $orderLabel = isset($snap['order_label']) && is_string($snap['order_label']) && trim($snap['order_label']) !== ''
                ? trim($snap['order_label'])
                : null;

            return [
                'id' => $o->id,
                'branch_id' => $o->branch_id,
                'branch_name' => $o->branch?->name,
                'pos_shift_id' => $o->pos_shift_id,
                'shift_number' => $o->shift?->shift_number,
                'shift_status' => $o->shift?->status,
                'device_id' => $o->device_id,
                'cashier_user_id' => $o->cashier_user_id,
                'cashier_name' => $o->cashier?->full_name,
                'customer_id' => $o->customer_id,
                'customer_name' => $o->customer?->name,
                'client_generated_uuid' => $o->client_generated_uuid,
                'receipt_number' => $o->receipt_number,
                'payment_method' => $o->payment_method,
                'order_type' => $orderType,
                'order_label' => $orderLabel,
                'subtotal_amount' => (float) $o->subtotal_amount,
                'discount_amount' => (float) $o->discount_amount,
                'tax_amount' => (float) $o->tax_amount,
                'service_charge_amount' => (float) $o->service_charge_amount,
                'total_amount' => (float) $o->total_amount,
                'voucher_code' => $o->voucher_code,
                'voucher_discount_amount' => (float) ($o->voucher_discount_amount ?? 0),
                'loyalty_points_redeemed' => (int) ($o->loyalty_points_redeemed ?? 0),
                'loyalty_redeem_amount' => (float) ($o->loyalty_redeem_amount ?? 0),
                'loyalty_points_earned' => (int) ($o->loyalty_points_earned ?? 0),
                'transaction_timestamp' => $o->transaction_timestamp?->toIso8601String(),
                'is_offline_origin' => (bool) $o->is_offline_origin,
                'is_voided' => $o->voidRecord !== null,
                'void_reason' => $o->voidRecord?->reason,
                'refund_count' => $o->refunds->count(),
                'payments' => $o->payments->map(static fn ($p): array => [
                    'id' => $p->id,
                    'pos_payment_channel_id' => $p->pos_payment_channel_id,
                    'channel_code' => $p->channel?->code,
                    'channel_name' => $p->channel?->name ?? $p->payment_method,
                    'bank_name' => $p->channel?->bank_name,
                    'payment_method' => $p->payment_method,
                    'card_type' => $p->card_type,
                    'amount' => (float) $p->amount,
                    'tendered_amount' => $p->tendered_amount !== null ? (float) $p->tendered_amount : null,
                    'change_amount' => (float) $p->change_amount,
                    'mdr_rate_pct' => (float) $p->mdr_rate_pct,
                    'mdr_amount' => (float) $p->mdr_amount,
                    'approval_code' => $p->approval_code,
                    'rrn' => $p->rrn,
                    'last4' => $p->last4,
                    'reference_code' => $p->reference_code,
                ])->values()->all(),
                'lines' => $o->lines->map(static fn ($l): array => [
                    'id' => $l->id,
                    'product_id' => $l->product_id,
                    'sku' => $l->product?->sku,
                    'product_name' => $l->product?->name,
                    'uom_name' => $l->uom_name,
                    'qty' => (float) $l->qty,
                    'unit_price_snapshot' => (float) $l->unit_price_snapshot,
                    'tax_rate_snapshot' => (float) $l->tax_rate_snapshot,
                    'line_total' => (float) $l->line_total,
                    'note' => $l->note,
                ])->values()->all(),
            ];
        })->values()->all();
    }

    /** @return Collection<int, PosRefund> */
    public function listRefunds(Tenant $tenant, ?Branch $branch): Collection
    {
        return PosRefund::query()
            ->with(['order:id,receipt_number,payment_method', 'requester:id,full_name', 'lines.product:id,sku,name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();
    }
}
