<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PosOrderPayment extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'pos_order_payments';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'pos_shift_id',
        'pos_order_id',
        'pos_payment_channel_id',
        'payment_method',
        'card_type',
        'amount',
        'tendered_amount',
        'change_amount',
        'mdr_rate_pct',
        'mdr_amount',
        'is_mdr_booked_at_sale',
        'approval_code',
        'rrn',
        'last4',
        'reference_code',
        'clearing_coa_id',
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
            'amount' => 'float',
            'tendered_amount' => 'float',
            'change_amount' => 'float',
            'mdr_rate_pct' => 'float',
            'mdr_amount' => 'float',
            'is_mdr_booked_at_sale' => 'boolean',
            'is_sample_data' => 'boolean',
            'created_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(PosOrder::class, 'pos_order_id');
    }

    public function channel(): BelongsTo
    {
        return $this->belongsTo(PosPaymentChannel::class, 'pos_payment_channel_id');
    }

    public function clearingCoa(): BelongsTo
    {
        return $this->belongsTo(ChartOfAccount::class, 'clearing_coa_id');
    }
}
