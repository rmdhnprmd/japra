<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class StockOpnameLine extends Model
{
    use BelongsToTenant, HasUuids;

    public $timestamps = false;

    protected $table = 'stock_opname_lines';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'stock_opname_id',
        'product_id',
        'counted_at_snapshot_qty',
        'counted_qty',
        'adjustment_variance',
        'unit_cost_snapshot',
        'counted_at',
        'notes',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'counted_at' => 'datetime',
        ];
    }

    public function opname(): BelongsTo
    {
        return $this->belongsTo(StockOpname::class, 'stock_opname_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id')->withTrashed();
    }
}
