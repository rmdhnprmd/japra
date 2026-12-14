<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PurchaseOrderLine extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'purchase_order_lines';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'purchase_order_id',
        'product_id',
        'uom_name',
        'conversion_to_base',
        'ordered_qty',
        'received_qty',
        'unit_price',
        'tax_rate',
        'line_total',
        'notes',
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
            'is_sample_data' => 'boolean',
        ];
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'purchase_order_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id')->withTrashed();
    }
}
