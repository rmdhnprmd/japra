<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class ApprovalItem extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'approval_items';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'subject_type',
        'subject_id',
        'subject_reference',
        'subject_summary',
        'maker_user_id',
        'amount',
        'tier_level',
        'status',
        'rule_code',
        'resubmit_count',
        'version',
        'first_submitted_at',
        'sla_due_at',
        'sla_warning_at',
        'sla_breach_at',
        'sla_warning_sent_at',
        'sla_breached_at',
        'sla_paused_at',
        'decided_by',
        'decided_at',
        'decision_notes',
        'has_anomaly_flag',
        'requires_single_owner_override',
        'is_payroll_final',
        'payroll_sub_batch',
        'is_period_reopen',
        'timeline',
        'action_payload',
        'is_sample_data',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'tier_level' => 'integer',
            'resubmit_count' => 'integer',
            'version' => 'integer',
            'first_submitted_at' => 'datetime',
            'sla_due_at' => 'datetime',
            'sla_warning_at' => 'datetime',
            'sla_breach_at' => 'datetime',
            'sla_warning_sent_at' => 'datetime',
            'sla_breached_at' => 'datetime',
            'sla_paused_at' => 'datetime',
            'decided_at' => 'datetime',
            'has_anomaly_flag' => 'boolean',
            'requires_single_owner_override' => 'boolean',
            'is_payroll_final' => 'boolean',
            'is_period_reopen' => 'boolean',
            'timeline' => 'array',
            'action_payload' => 'array',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function maker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'maker_user_id');
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }
}
