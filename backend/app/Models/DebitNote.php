<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class DebitNote extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'debit_notes';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'supplier_id',
        'supplier_bill_id',
        'goods_received_note_id',
        'dn_number',
        'return_type',
        'reason',
        'notes',
        'status',
        'subtotal',
        'tax_amount',
        'total_amount',
        'ap_debited_amount',
        'supplier_credit_amount',
        'supplier_credit_remaining',
        'inventory_value_removed',
        'created_by',
        'approved_by',
        'approved_at',
        'return_dispatched_by',
        'return_dispatched_at',
        'return_journal_entry_id',
        'posted_by',
        'posted_at',
        'reversal_journal_entry_id',
        'cancelled_by',
        'cancelled_at',
        'cancellation_reason',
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
            'approved_at' => 'datetime',
            'return_dispatched_at' => 'datetime',
            'posted_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'created_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class, 'supplier_id')->withTrashed();
    }

    public function supplierBill(): BelongsTo
    {
        return $this->belongsTo(SupplierBill::class, 'supplier_bill_id');
    }

    public function goodsReceivedNote(): BelongsTo
    {
        return $this->belongsTo(GoodsReceivedNote::class, 'goods_received_note_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function returnDispatcher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'return_dispatched_by');
    }

    public function poster(): BelongsTo
    {
        return $this->belongsTo(User::class, 'posted_by');
    }

    public function canceller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function returnJournalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'return_journal_entry_id');
    }

    public function reversalJournalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'reversal_journal_entry_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(DebitNoteLine::class, 'debit_note_id');
    }
}
