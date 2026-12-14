<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class ProductUom extends Model
{
    use BelongsToTenant, HasUuids;

    public $timestamps = false;

    protected $table = 'product_uoms';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'product_id',
        'uom_name',
        'conversion_to_base',
        'barcode',
        'sell_price_override',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id')->withTrashed();
    }
}
