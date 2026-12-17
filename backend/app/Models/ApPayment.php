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
 * Outbound Accounts Payable cash/bank disbursement or supplier deposit (DP PO).
 */
class ApPayment extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'ap_payments';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'supplier_id',
        'purchase_order_id',
        'payment_number',
        'payment_type',
        'cash_bank_account_id',
        'payment_date',
        'transfer_reference',
        'payment_proof_attachment_key',
        'paid_amount',
        'currency_code',
        'exchange_rate',
        'foreign_amount',
        'base_amount',
        'realized_fx_gain_loss',
        'allocated_amount',
        'unallocated_amount',
        'pph_tax_mapping_id',
        'pph_tax_category',
        'pph_tax_object_code',
        'pph_tax_rate',
        'pph_dpp_amount',
        'pph_withheld_amount',
        'pph_certificate_number',
        'pph_certificate_date',
        'withholding_tax_certificate_id',
        'status',
        'journal_entry_id',
        'paid_by',
        'paid_at',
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
            'paid_at' => 'datetime',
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

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'purchase_order_id');
    }

    public function cashBankAccount(): BelongsTo
    {
        return $this->belongsTo(CashBankAccount::class, 'cash_bank_account_id');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function payer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'paid_by');
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(ApPaymentAllocation::class, 'ap_payment_id');
    }

    public function pphTaxMapping(): BelongsTo
    {
        return $this->belongsTo(TaxMapping::class, 'pph_tax_mapping_id');
    }

    public function withholdingTaxCertificate(): BelongsTo
    {
        return $this->belongsTo(WithholdingTaxCertificate::class, 'withholding_tax_certificate_id');
    }
}
