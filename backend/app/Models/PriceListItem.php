<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PriceListItem extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'price_list_items';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'price_list_id',
        'product_id',
        'uom_name',
        'min_qty',
        'unit_price',
        'discount_percent',
        'valid_from',
        'valid_to',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'min_qty' => 'float',
            'unit_price' => 'float',
            'discount_percent' => 'float',
            'valid_from' => 'date',
            'valid_to' => 'date',
        ];
    }

    public function priceList(): BelongsTo
    {
        return $this->belongsTo(PriceList::class, 'price_list_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id')->withTrashed();
    }
}
