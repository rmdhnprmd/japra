<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class AccountingPeriod extends Model
{
    use BelongsToTenant, HasUuids;

    public $timestamps = false;

    protected $table = 'accounting_periods';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'period_year_month',
        'status',
        'reopen_count',
        'reopen_window_ends_at',
        'locked_by',
        'locked_at',
        'reopen_reason',
        'reopen_requested_by',
        'reopen_requested_at',
        'compliance_clearance_status',
        'compliance_clearance_notes',
        'compliance_decided_by',
        'compliance_decided_at',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'reopen_count' => 'integer',
            'reopen_window_ends_at' => 'datetime',
            'locked_at' => 'datetime',
            'reopen_requested_at' => 'datetime',
            'compliance_decided_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function locker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'locked_by');
    }

    public function reopenRequester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reopen_requested_by');
    }

    public function complianceDecider(): BelongsTo
    {
        return $this->belongsTo(PlatformUser::class, 'compliance_decided_by');
    }
}
