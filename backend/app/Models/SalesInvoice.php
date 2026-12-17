<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class SalesInvoice extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'sales_invoices';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'sales_order_id',
        'delivery_order_id',
        'customer_id',
        'invoice_number',
        'tax_invoice_no',
        'nsfp_allocation_id',
        'tax_invoice_date',
        'tax_transaction_code',
        'invoice_mode',
        'progress_percent',
        'progress_label',
        'status',
        'total_amount',
        'currency_code',
        'exchange_rate',
        'foreign_amount',
        'base_amount',
        'paid_amount',
        'credited_amount',
        'voucher_code',
        'voucher_discount_amount',
        'loyalty_points_redeemed',
        'loyalty_redeem_amount',
        'loyalty_points_earned',
        'due_date',
        'notes',
        'cost_center_id',
        'department_id',
        'project_id',
        'idempotency_key',
        'created_by',
        'ar_verified_by',
        'ar_verified_at',
        'ar_payment_reference',
        'ar_cash_bank_account_id',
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
            'tax_invoice_date' => 'date',
            'ar_verified_at' => 'datetime',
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

    public function deliveryOrder(): BelongsTo
    {
        return $this->belongsTo(DeliveryOrder::class, 'delivery_order_id');
    }

    public function nsfpAllocation(): BelongsTo
    {
        return $this->belongsTo(NsfpAllocation::class, 'nsfp_allocation_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'ar_verified_by');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(SalesInvoiceLine::class, 'sales_invoice_id');
    }

    public function creditNotes(): HasMany
    {
        return $this->hasMany(CreditNote::class, 'sales_invoice_id');
    }

    public function arAllocations(): HasMany
    {
        return $this->hasMany(ArAllocation::class, 'sales_invoice_id');
    }

    public function arCreditApplications(): HasMany
    {
        return $this->hasMany(ArCreditApplication::class, 'sales_invoice_id');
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
}
