<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class AssetDepreciationLine extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'asset_depreciation_lines';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'run_id',
        'asset_id',
        'period_year_month',
        'opening_accumulated_depreciation',
        'depreciation_amount',
        'closing_accumulated_depreciation',
        'closing_net_book_value',
        'units_produced',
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
            'opening_accumulated_depreciation' => 'decimal:4',
            'depreciation_amount' => 'decimal:4',
            'closing_accumulated_depreciation' => 'decimal:4',
            'closing_net_book_value' => 'decimal:4',
            'units_produced' => 'decimal:4',
            'is_sample_data' => 'boolean',
        ];
    }

    public function run(): BelongsTo
    {
        return $this->belongsTo(AssetDepreciationRun::class, 'run_id');
    }

    public function asset(): BelongsTo
    {
        return $this->belongsTo(FixedAsset::class, 'asset_id');
    }
}
