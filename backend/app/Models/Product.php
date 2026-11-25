<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class Product extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'products';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'business_unit_id',
        'sku',
        'barcode',
        'name',
        'base_uom',
        'default_sell_price',
        'tax_rate',
        'is_stock_tracked',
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
            'is_sample_data' => 'boolean',
        ];
    }

    public function businessUnit(): BelongsTo
    {
        return $this->belongsTo(BusinessUnit::class, 'business_unit_id');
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
