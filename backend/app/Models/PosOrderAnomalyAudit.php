<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PosOrderAnomalyAudit extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'pos_order_anomaly_audits';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'pos_order_id',
        'pos_shift_id',
        'cashier_user_id',
        'rule_code',
        'status',
        'revoked_authorizer_id',
        'pin_revoked_at',
        'discrepancy_amount',
        'resolution_notes',
        'reimbursement_journal_entry_id',
        'shortage_claim_id',
        'approval_item_id',
        'details',
        'resolved_by',
        'resolved_at',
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
            'details' => 'array',
            'is_sample_data' => 'boolean',
            'pin_revoked_at' => 'datetime',
            'resolved_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(PosOrder::class, 'pos_order_id');
    }

    public function cashier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cashier_user_id');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}
