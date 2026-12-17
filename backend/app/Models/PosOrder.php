<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Symfony\Component\Uid\Uuid;

class PosOrder extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'pos_orders';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'pos_shift_id',
        'device_id',
        'cashier_user_id',
        'customer_id',
        'journal_entry_id',
        'client_generated_uuid',
        'aborted_qris_intent_id',
        'receipt_number',
        'payment_method',
        'subtotal_amount',
        'discount_amount',
        'tax_amount',
        'service_charge_amount',
        'total_amount',
        'voucher_code',
        'voucher_discount_amount',
        'loyalty_points_redeemed',
        'loyalty_redeem_amount',
        'loyalty_points_earned',
        'status',
        'transaction_timestamp',
        'posting_date',
        'synced_at',
        'snapshot',
        'is_sample_data',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'snapshot' => 'array',
            'is_sample_data' => 'boolean',
            'transaction_timestamp' => 'datetime',
            'synced_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(PosShift::class, 'pos_shift_id');
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(PosDevice::class, 'device_id');
    }

    public function cashier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cashier_user_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PosOrderLine::class, 'pos_order_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PosOrderPayment::class, 'pos_order_id');
    }

    public function voidRecord(): HasOne
    {
        return $this->hasOne(PosVoid::class, 'pos_order_id');
    }

    public function refunds(): HasMany
    {
        return $this->hasMany(PosRefund::class, 'pos_order_id');
    }
}
