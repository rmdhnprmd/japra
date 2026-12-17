<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PayslipDistribution extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'payslip_distributions';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'payroll_batch_id',
        'payroll_batch_item_id',
        'employee_id',
        'channel',
        'recipient_masked',
        'status',
        'attempt_count',
        'idempotency_key',
        'provider_message_id',
        'failure_reason',
        'password_mode',
        'dispatched_by',
        'sent_at',
        'last_attempt_at',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'attempt_count' => 'integer',
            'sent_at' => 'datetime',
            'last_attempt_at' => 'datetime',
        ];
    }

    public function payrollBatch(): BelongsTo
    {
        return $this->belongsTo(PayrollBatch::class, 'payroll_batch_id');
    }

    public function payrollBatchItem(): BelongsTo
    {
        return $this->belongsTo(PayrollBatchItem::class, 'payroll_batch_item_id');
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }
}
