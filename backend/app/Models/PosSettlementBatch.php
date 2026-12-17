<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class PosSettlementBatch extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'pos_settlement_batches';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'pos_payment_channel_id',
        'settlement_number',
        'settlement_date',
        'period_from',
        'period_to',
        'settlement_coa_id',
        'gross_zreport_amount',
        'expected_mdr_amount',
        'settled_bank_amount',
        'actual_mdr_amount',
        'variance_amount',
        'status',
        'bank_reference',
        'notes',
        'order_payment_count',
        'journal_entry_id',
        'created_by',
        'posted_by',
        'posted_at',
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
            'settlement_date' => 'date',
            'period_from' => 'date',
            'period_to' => 'date',
            'gross_zreport_amount' => 'float',
            'expected_mdr_amount' => 'float',
            'settled_bank_amount' => 'float',
            'actual_mdr_amount' => 'float',
            'variance_amount' => 'float',
            'order_payment_count' => 'integer',
            'posted_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function channel(): BelongsTo
    {
        return $this->belongsTo(PosPaymentChannel::class, 'pos_payment_channel_id');
    }

    public function settlementCoa(): BelongsTo
    {
        return $this->belongsTo(ChartOfAccount::class, 'settlement_coa_id');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function poster(): BelongsTo
    {
        return $this->belongsTo(User::class, 'posted_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PosSettlementBatchItem::class, 'pos_settlement_batch_id');
    }
}
