<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class PurchaseRfqLine extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'purchase_rfq_lines';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'purchase_rfq_id',
        'product_id',
        'qty_requested',
        'target_unit_price',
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
            'qty_requested' => 'decimal:4',
            'target_unit_price' => 'decimal:4',
        ];
    }

    public function rfq(): BelongsTo
    {
        return $this->belongsTo(PurchaseRfq::class, 'purchase_rfq_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id')->withTrashed();
    }

    public function vendorQuotes(): HasMany
    {
        return $this->hasMany(PurchaseRfqVendorQuote::class, 'purchase_rfq_line_id');
    }
}
