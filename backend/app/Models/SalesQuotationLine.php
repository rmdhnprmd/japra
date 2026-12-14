<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class SalesQuotationLine extends Model
{
    use BelongsToTenant, HasUuids;

    public $timestamps = false;

    protected $table = 'sales_quotation_lines';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'sales_quotation_id',
        'product_id',
        'uom_name',
        'conversion_to_base',
        'qty',
        'unit_price',
        'discount_amount',
        'tax_rate',
        'line_total',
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

