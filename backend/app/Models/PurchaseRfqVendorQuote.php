<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PurchaseRfqVendorQuote extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'purchase_rfq_vendor_quotes';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'purchase_rfq_vendor_id',
        'purchase_rfq_line_id',
        'quoted_unit_price',
        'quoted_line_total',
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
            'quoted_unit_price' => 'decimal:4',
            'quoted_line_total' => 'decimal:4',
        ];
    }

    public function rfqVendor(): BelongsTo
    {
        return $this->belongsTo(PurchaseRfqVendor::class, 'purchase_rfq_vendor_id');
    }

    public function rfqLine(): BelongsTo
    {
        return $this->belongsTo(PurchaseRfqLine::class, 'purchase_rfq_line_id');
    }
}
