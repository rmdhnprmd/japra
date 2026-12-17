<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PosSettlementBatchItem extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'pos_settlement_batch_items';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'pos_settlement_batch_id',
        'pos_order_payment_id',
        'gross_amount',
        'expected_mdr_amount',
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
            'gross_amount' => 'float',
            'expected_mdr_amount' => 'float',
            'is_sample_data' => 'boolean',
            'created_at' => 'datetime',
        ];
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(PosSettlementBatch::class, 'pos_settlement_batch_id');
    }

    public function orderPayment(): BelongsTo
    {
        return $this->belongsTo(PosOrderPayment::class, 'pos_order_payment_id');
    }
}
