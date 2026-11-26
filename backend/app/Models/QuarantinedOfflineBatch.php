<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class QuarantinedOfflineBatch extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'quarantined_offline_batches';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'device_id',
        'quarantine_batch_id',
        'reason_code',
        'status',
        'payload',
        'receipt_count',
        'total_amount',
        'approval_item_id',
        'reconciliation_journal_entry_id',
        'notes',
        'resolved_by',
        'resolved_at',
        'purge_reason',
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
            'receipt_count' => 'integer',
            'is_sample_data' => 'boolean',
            'resolved_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(PosDevice::class, 'device_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PosQuarantinedItem::class, 'quarantined_batch_ref_id');
    }
}
