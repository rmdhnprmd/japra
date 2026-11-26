<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PaymentTransaction extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'payment_transactions';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'device_id',
        'reference_type',
        'reference_id',
        'client_generated_uuid',
        'xendit_id',
        'xendit_external_id',
        'payment_method',
        'gross_amount',
        'fee_amount',
        'net_amount',
        'status',
        'paid_at',
        'expires_at',
        'qr_string',
        'pos_order_id',
        'conflict_detected',
        'checkout_snapshot',
        'raw_response',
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
            'checkout_snapshot' => 'array',
            'raw_response' => 'array',
            'conflict_detected' => 'boolean',
            'is_sample_data' => 'boolean',
            'paid_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }
}
