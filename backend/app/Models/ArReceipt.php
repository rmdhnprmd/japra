<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

/**
 * Customer AR cash/bank receipt record separating gross inflow from invoice AR allocation.
 */
class ArReceipt extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'ar_receipts';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'customer_id',
        'sales_order_id',
        'receipt_number',
        'receipt_type',
        'cash_bank_account_id',
        'payment_date',
        'transfer_reference',
        'payment_proof_attachment_key',
        'received_amount',
        'currency_code',
        'exchange_rate',
        'foreign_amount',
        'base_amount',
        'realized_fx_gain_loss',
        'allocated_amount',
        'refunded_amount',
        'unallocated_amount',
        'pph_withheld_amount',
        'pph_tax_category',
        'pph_tax_rate',
        'pph_certificate_number',
        'pph_certificate_date',
        'withholding_tax_certificate_id',
        'status',
        'journal_entry_id',
        'approval_item_id',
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
            'payment_date' => 'date',
            'pph_certificate_date' => 'date',
            'verified_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'customer_id')->withTrashed();
    }

    public function salesOrder(): BelongsTo
    {
        return $this->belongsTo(SalesOrder::class, 'sales_order_id');
    }

    public function cashBankAccount(): BelongsTo
    {
        return $this->belongsTo(CashBankAccount::class, 'cash_bank_account_id');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function approvalItem(): BelongsTo
    {
        return $this->belongsTo(ApprovalItem::class, 'approval_item_id');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(ArAllocation::class, 'ar_receipt_id');
    }

    public function withholdingTaxCertificate(): BelongsTo
    {
        return $this->belongsTo(WithholdingTaxCertificate::class, 'withholding_tax_certificate_id');
    }
}
