<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class AssetFiscalSchedule extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'asset_fiscal_schedules';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'asset_id',
        'fiscal_year',
        'year_index',
        'fiscal_group',
        'fiscal_method',
        'fiscal_rate',
        'opening_fiscal_nbv',
        'fiscal_depreciation_amount',
        'closing_fiscal_accumulated',
        'closing_fiscal_nbv',
        'commercial_depreciation_amount',
        'fiscal_correction_amount',
        'correction_type',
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
            'fiscal_year' => 'integer',
            'year_index' => 'integer',
            'fiscal_rate' => 'decimal:4',
            'opening_fiscal_nbv' => 'decimal:4',
            'fiscal_depreciation_amount' => 'decimal:4',
            'closing_fiscal_accumulated' => 'decimal:4',
            'closing_fiscal_nbv' => 'decimal:4',
            'commercial_depreciation_amount' => 'decimal:4',
            'fiscal_correction_amount' => 'decimal:4',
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
}
