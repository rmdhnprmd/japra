<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class SupplierBill extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'supplier_bills';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'purchase_order_id',
        'supplier_id',
        'bill_number',
        'vendor_invoice_no',
        'tax_invoice_no',
        'is_vat_creditable',
        'attachment_key',
        'notes',
        'status',
        'total_amount',
        'currency_code',
        'exchange_rate',
        'foreign_amount',
        'base_amount',
        'paid_amount',
        'debited_amount',
        'pph_tax_mapping_id',
        'pph_tax_category',
        'pph_tax_object_code',
        'pph_tax_rate',
        'pph_dpp_amount',
        'pph_withheld_amount',
        'net_payable_amount',
        'pph_certificate_number',
        'pph_certificate_date',
        'withholding_tax_certificate_id',
        'due_date',
        'cost_center_id',
        'department_id',
        'project_id',
        'idempotency_key',
        'created_by',
        'verified_by',
        'approved_by',
        'paid_by',
        'submitted_at',
        'verified_at',
        'approved_at',
        'paid_at',
        'last_payment_reference',
        'last_paid_cash_bank_account_id',
        'settlement_approval_item_id',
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
            'due_date' => 'date',
            'pph_certificate_date' => 'date',
            'submitted_at' => 'datetime',
            'verified_at' => 'datetime',
            'approved_at' => 'datetime',
            'paid_at' => 'datetime',
            'is_vat_creditable' => 'boolean',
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

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function payer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'paid_by');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(SupplierBillLine::class, 'supplier_bill_id');
    }

    public function pphTaxMapping(): BelongsTo
    {
        return $this->belongsTo(TaxMapping::class, 'pph_tax_mapping_id');
    }

    public function withholdingTaxCertificate(): BelongsTo
    {
        return $this->belongsTo(WithholdingTaxCertificate::class, 'withholding_tax_certificate_id');
    }

    public function netPayableAmount(): float
    {
        $total = round((float) $this->total_amount, 4);
        $pph = round((float) ($this->pph_withheld_amount ?? 0.0), 4);

        return max(0.0, round($total - $pph, 4));
    }

    public function openBalance(): float
    {
        if ($this->status === 'CANCELLED') {
            return 0.0;
        }

        return max(0.0, round($this->netPayableAmount() - (float) $this->paid_amount - (float) $this->debited_amount, 4));
    }

    public function debitNotes(): HasMany
    {
        return $this->hasMany(DebitNote::class, 'supplier_bill_id');
    }

    public function apPaymentAllocations(): HasMany
    {
        return $this->hasMany(ApPaymentAllocation::class, 'supplier_bill_id');
    }

    public function apCreditApplications(): HasMany
    {
        return $this->hasMany(ApCreditApplication::class, 'supplier_bill_id');
    }

    public function costCenter(): BelongsTo
    {
        return $this->belongsTo(CostCenter::class, 'cost_center_id');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class, 'project_id');
    }

    public function fixedAssets(): HasMany
    {
        return $this->hasMany(FixedAsset::class, 'supplier_bill_id');
    }
}
