<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Symfony\Component\Uid\Uuid;

class Product extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    protected $table = 'products';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'business_unit_id',
        'category_id',
        'sku',
        'barcode',
        'name',
        'short_description',
        'image_data_url',
        'image_updated_at',
        'base_uom',
        'default_sell_price',
        'tax_rate',
        'is_stock_tracked',
        'track_batch_expiry',
        'track_batches',
        'use_bins',
        'valuation_method',
        'standard_cost',
        'unit_weight_kg',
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
            'is_stock_tracked' => 'boolean',
            'track_batch_expiry' => 'boolean',
            'track_batches' => 'boolean',
            'use_bins' => 'boolean',
            'is_sample_data' => 'boolean',
            'image_updated_at' => 'datetime',
        ];
    }

    public function businessUnit(): BelongsTo
    {
        return $this->belongsTo(BusinessUnit::class, 'business_unit_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ProductCategory::class, 'category_id');
    }

    public function uoms(): HasMany
    {
        return $this->hasMany(ProductUom::class, 'product_id');
    }

    public function branchStocks(): HasMany
    {
        return $this->hasMany(BranchProductStock::class, 'product_id');
    }
}
