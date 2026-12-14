<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class ProductCategory extends Model
{
    use BelongsToTenant, HasUuids;

    /** @var list<string> */
    public const ICON_KEYS = [
        'food',
        'drink',
        'coffee',
        'bakery',
        'grocery',
        'retail',
        'service',
        'general',
        'electronics',
        'fashion',
        'beauty',
        'health',
        'home',
        'hardware',
        'automotive',
        'stationery',
    ];

    protected $table = 'product_categories';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'name',
        'slug',
        'icon_key',
        'sort_order',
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
            'sort_order' => 'integer',
            'is_sample_data' => 'boolean',
        ];
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class, 'category_id');
    }
}
