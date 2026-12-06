<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class AssetDisposal extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'asset_disposals';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'asset_id',
        'disposal_number',
        'disposal_reason',
        'disposal_date',
        'disposal_proceeds',
        'settlement_coa_code',
        'acquisition_cost_snapshot',
        'accumulated_depreciation_snapshot',
        'book_value_at_disposal',
        'gain_loss_amount',
        'status',
        'notes',
        'verification_notes',
        'decision_notes',
        'requested_by',
        'verified_by',
        'verified_at',
        'approval_item_id',
        'approved_by',
        'approved_at',
        'journal_entry_id',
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
            'disposal_date' => 'date',
            'disposal_proceeds' => 'decimal:4',
            'acquisition_cost_snapshot' => 'decimal:4',
            'accumulated_depreciation_snapshot' => 'decimal:4',
            'book_value_at_disposal' => 'decimal:4',
            'gain_loss_amount' => 'decimal:4',
            'verified_at' => 'datetime',
            'approved_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function asset(): BelongsTo
    {
        return $this->belongsTo(FixedAsset::class, 'asset_id');
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function approvalItem(): BelongsTo
    {
        return $this->belongsTo(ApprovalItem::class, 'approval_item_id');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }
}
