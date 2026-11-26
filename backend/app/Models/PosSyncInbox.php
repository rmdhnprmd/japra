<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class PosSyncInbox extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'pos_sync_inbox';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'device_id',
        'batch_idempotency_key',
        'payload',
        'received_at',
        'committed_at',
        'status',
        'failed_reason',
        'resolution_action',
        'replaced_by_batch_key',
        'resolved_by',
        'resolved_at',
        'audit_metadata',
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
            'audit_metadata' => 'array',
            'is_sample_data' => 'boolean',
            'received_at' => 'datetime',
            'committed_at' => 'datetime',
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

    public function failedItems(): HasMany
    {
        return $this->hasMany(PosSyncFailedItem::class, 'pos_sync_inbox_id');
    }
}
