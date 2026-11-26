<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PosQuarantinedItem extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'pos_quarantined_items';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'device_id',
        'quarantined_batch_ref_id',
        'client_generated_uuid',
        'receipt_number',
        'reason_code',
        'status',
        'pos_order_id',
        'payload',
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
            'payload' => 'array',
            'is_sample_data' => 'boolean',
        ];
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(QuarantinedOfflineBatch::class, 'quarantined_batch_ref_id');
    }
}
