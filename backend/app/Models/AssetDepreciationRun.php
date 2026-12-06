<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class AssetDepreciationRun extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'asset_depreciation_runs';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'run_number',
        'period_year_month',
        'posting_date',
        'asset_count',
        'total_depreciation_amount',
        'status',
        'journal_entry_id',
        'approval_item_id',
        'created_by',
        'verified_by',
        'verified_at',
        'notes',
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
            'posting_date' => 'date',
            'asset_count' => 'integer',
            'total_depreciation_amount' => 'decimal:4',
            'verified_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function approvalItem(): BelongsTo
    {
        return $this->belongsTo(ApprovalItem::class, 'approval_item_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(AssetDepreciationLine::class, 'run_id');
    }
}
