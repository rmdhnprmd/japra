<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class PurchaseRfqVendor extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'purchase_rfq_vendors';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'purchase_rfq_id',
        'supplier_id',
        'quote_status',
        'quote_reference',
        'quoted_total',
        'lead_time_days',
        'payment_terms_notes',
        'valid_until',
        'quoted_at',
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
            'quoted_total' => 'decimal:4',
            'lead_time_days' => 'integer',
            'valid_until' => 'date',
            'quoted_at' => 'datetime',
        ];
    }

    public function rfq(): BelongsTo
    {
        return $this->belongsTo(PurchaseRfq::class, 'purchase_rfq_id');
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class, 'supplier_id')->withTrashed();
    }

    public function lineQuotes(): HasMany
    {
        return $this->hasMany(PurchaseRfqVendorQuote::class, 'purchase_rfq_vendor_id');
    }
}
