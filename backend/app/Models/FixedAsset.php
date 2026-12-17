<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class FixedAsset extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'fixed_assets';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'asset_code',
        'asset_tag',
        'name',
        'category',
        'location_label',
        'serial_number',
        'acquisition_date',
        'in_service_date',
        'acquisition_cost',
        'salvage_value',
        'useful_life_months',
        'depreciation_method',
        'total_units',
        'units_produced_total',
        'fiscal_group',
        'fiscal_depreciation_method',
        'fiscal_useful_life_years',
        'fiscal_rate',
        'fiscal_accumulated_depreciation',
        'fiscal_net_book_value',
        'accumulated_depreciation',
        'net_book_value',
        'last_depreciated_period',
        'status',
        'supplier_id',
        'supplier_bill_id',
        'supplier_bill_line_id',
        'purchase_order_id',
        'purchase_order_line_id',
        'acquisition_journal_entry_id',
        'notes',
        'created_by',
        'verified_by',
        'verified_at',
        'disposed_at',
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
            'acquisition_date' => 'date',
            'in_service_date' => 'date',
            'acquisition_cost' => 'decimal:4',
            'salvage_value' => 'decimal:4',
            'useful_life_months' => 'integer',
            'total_units' => 'decimal:4',
            'units_produced_total' => 'decimal:4',
            'fiscal_useful_life_years' => 'integer',
            'fiscal_rate' => 'decimal:4',
            'fiscal_accumulated_depreciation' => 'decimal:4',
            'fiscal_net_book_value' => 'decimal:4',
            'accumulated_depreciation' => 'decimal:4',
            'net_book_value' => 'decimal:4',
            'verified_at' => 'datetime',
            'disposed_at' => 'datetime',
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

    public function supplierBillLine(): BelongsTo
    {
        return $this->belongsTo(SupplierBillLine::class, 'supplier_bill_line_id');
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'purchase_order_id');
    }

    public function fiscalSchedules(): HasMany
    {
        return $this->hasMany(AssetFiscalSchedule::class, 'asset_id')->orderBy('fiscal_year');
    }

    public function acquisitionJournal(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'acquisition_journal_entry_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(AssetMaintenanceSchedule::class, 'asset_id')->orderBy('next_due_date');
    }

    public function tickets(): HasMany
    {
        return $this->hasMany(AssetMaintenanceTicket::class, 'asset_id')->orderByDesc('scheduled_date');
    }

    public function depreciationLines(): HasMany
    {
        return $this->hasMany(AssetDepreciationLine::class, 'asset_id')->orderByDesc('period_year_month');
    }

    public function disposals(): HasMany
    {
        return $this->hasMany(AssetDisposal::class, 'asset_id')->orderByDesc('created_at');
    }
}
