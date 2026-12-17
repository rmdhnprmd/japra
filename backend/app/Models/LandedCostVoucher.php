<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class LandedCostVoucher extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'landed_cost_vouchers';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'voucher_number',
        'voucher_date',
        'status',
        'allocation_method',
        'supplier_bill_id',
        'expense_coa_id',
        'currency_code',
        'exchange_rate',
        'foreign_total_cost',
        'total_cost',
        'cost_center_id',
        'department_id',
        'project_id',
        'cost_components_json',
        'notes',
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
            'voucher_date' => 'date',
            'posted_at' => 'datetime',
            'cost_components_json' => 'array',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function supplierBill(): BelongsTo
    {
        return $this->belongsTo(SupplierBill::class, 'supplier_bill_id');
    }

    public function expenseCoa(): BelongsTo
    {
        return $this->belongsTo(ChartOfAccount::class, 'expense_coa_id');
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

    public function grnLinks(): HasMany
    {
        return $this->hasMany(LandedCostVoucherGrn::class, 'landed_cost_voucher_id');
    }

    public function goodsReceivedNotes(): BelongsToMany
    {
        return $this->belongsToMany(
            GoodsReceivedNote::class,
            'landed_cost_voucher_grns',
            'landed_cost_voucher_id',
            'goods_received_note_id',
        );
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(LandedCostAllocation::class, 'landed_cost_voucher_id');
    }
}
