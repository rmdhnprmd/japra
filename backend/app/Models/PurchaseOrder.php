<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class PurchaseOrder extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'purchase_orders';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'supplier_id',
        'purchase_requisition_id',
        'purchase_rfq_id',
        'project_id',
        'po_number',
        'status',
        'total_amount',
        'currency_code',
        'exchange_rate',
        'foreign_amount',
        'base_amount',
        'expected_delivery_date',
        'notes',
        'idempotency_key',
        'created_by',
        'creator_signature',
        'creator_signed_at',
        'approved_by',
        'approver_signature',
        'approved_at',
        'submitted_at',
        'last_emailed_at',
        'last_emailed_to',
        'last_whatsapp_sent_at',
        'last_whatsapp_sent_to',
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
            'expected_delivery_date' => 'date',
            'creator_signed_at' => 'datetime',
            'approved_at' => 'datetime',
            'submitted_at' => 'datetime',
            'last_emailed_at' => 'datetime',
            'last_whatsapp_sent_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class, 'supplier_id')->withTrashed();
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PurchaseOrderLine::class, 'purchase_order_id');
    }

    public function grns(): HasMany
    {
        return $this->hasMany(GoodsReceivedNote::class, 'purchase_order_id');
    }

    public function supplierBills(): HasMany
    {
        return $this->hasMany(SupplierBill::class, 'purchase_order_id');
    }

    public function purchaseRequisition(): BelongsTo
    {
        return $this->belongsTo(PurchaseRequisition::class, 'purchase_requisition_id');
    }

    public function purchaseRfq(): BelongsTo
    {
        return $this->belongsTo(PurchaseRfq::class, 'purchase_rfq_id');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class, 'project_id');
    }
}
