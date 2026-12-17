<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Symfony\Component\Uid\Uuid;

class PayrollBatch extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'payroll_batches';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'run_group_id',
        'batch_number',
        'period_year_month',
        'run_type',
        'thr_holiday_date',
        'is_year_end_reconciliation',
        'batch_scope',
        'status',
        'requires_auditor_oversight',
        'auditor_challenge_hash',
        'auditor_challenge_expires_at',
        'auditor_challenge_consumed_at',
        'auditor_signed_at',
        'secondary_oversight_token',
        'auditor_decision_reason',
        'total_gross_amount',
        'total_thr_amount',
        'total_pph21_amount',
        'total_bpjs_employee',
        'total_bpjs_employer',
        'total_shortage_deduction',
        'total_net_amount',
        'created_by',
        'verified_by',
        'verified_at',
        'approved_by',
        'approved_at',
        'disbursed_by',
        'disbursed_at',
        'cash_bank_account_id',
        'disbursement_journal_entry_id',
        'reversal_journal_entry_id',
        'approval_item_id',
        'notes',
        'cost_center_id',
        'department_id',
        'project_id',
        'idempotency_key',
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
            'requires_auditor_oversight' => 'boolean',
            'is_year_end_reconciliation' => 'boolean',
            'thr_holiday_date' => 'date',
            'auditor_challenge_expires_at' => 'datetime',
            'auditor_challenge_consumed_at' => 'datetime',
            'auditor_signed_at' => 'datetime',
            'verified_at' => 'datetime',
            'approved_at' => 'datetime',
            'disbursed_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function disburser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'disbursed_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PayrollBatchItem::class, 'payroll_batch_id');
    }

    public function payoutBatch(): HasOne
    {
        return $this->hasOne(PayoutBatch::class, 'payroll_batch_id')->orderByDesc('created_at');
    }

    public function payslipDistributions(): HasMany
    {
        return $this->hasMany(PayslipDistribution::class, 'payroll_batch_id');
    }

    public function costCenter(): BelongsTo
    {
        return $this->belongsTo(CostCenter::class, 'cost_center_id');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class, 'project_id');
    }
}
