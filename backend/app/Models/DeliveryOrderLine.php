<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class DeliveryOrderLine extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'delivery_order_lines';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'delivery_order_id',
        'sales_order_line_id',
        'product_id',
        'uom_name',
        'conversion_to_base',
        'requested_qty',
        'dispatched_qty',
        'backorder_qty',
        'unit_cost_snapshot',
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

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id')->withTrashed();
    }
}

