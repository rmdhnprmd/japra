<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PosSyncFailedItem extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'pos_sync_failed_items';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'pos_sync_inbox_id',
        'client_generated_uuid',
        'receipt_number',
        'error_code',
        'failure_reason',
        'item_status',
        'resolution_action',
        'replaced_by_batch_key',
        'resolved_by',
        'resolved_at',
        'resolution_notes',
        'payload',
        'approval_item_id',
        'suspense_journal_entry_id',
        'stock_opname_id',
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
            'resolved_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function inbox(): BelongsTo
    {
        return $this->belongsTo(PosSyncInbox::class, 'pos_sync_inbox_id');
    }
}
