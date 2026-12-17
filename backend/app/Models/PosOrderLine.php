<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PosOrderLine extends Model
{
    use BelongsToTenant, HasUuids;

    public $timestamps = false;

    protected $table = 'pos_order_lines';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'pos_order_id',
        'product_id',
        'batch_id',
        'bin_id',
        'uom_name',
        'qty',
        'base_qty',
        'unit_price_snapshot',
        'tax_rate_snapshot',
        'cogs_unit_cost',
        'discount_amount',
        'line_total',
        'note',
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

    public function order(): BelongsTo
    {
        return $this->belongsTo(PosOrder::class, 'pos_order_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id')->withTrashed();
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(InventoryBatch::class, 'batch_id');
    }

    public function bin(): BelongsTo
    {
        return $this->belongsTo(WarehouseBin::class, 'bin_id');
    }
}
