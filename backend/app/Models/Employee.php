<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class Employee extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'employees';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'user_id',
        'employee_code',
        'full_name',
        'contact_email',
        'phone_number',
        'employment_type',
        'position_title',
        'department',
        'ptkp_status',
        'bank_code',
        'bank_account_number',
        'bank_account_holder',
        'monthly_base_salary',
        'is_executive',
        'tax_id_vault_ref',
        'nik_masked',
        'npwp_masked',
        'joined_at',
        'annual_leave_quota',
        'annual_leave_used',
        'status',
        'pseudonym_id',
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
            'is_executive' => 'boolean',
            'annual_leave_quota' => 'integer',
            'annual_leave_used' => 'integer',
            'joined_at' => 'date',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class, 'employee_id');
    }

    public function shifts(): HasMany
    {
        return $this->hasMany(WorkShift::class, 'employee_id');
    }

    public function leaveRequests(): HasMany
    {
        return $this->hasMany(LeaveRequest::class, 'employee_id');
    }
}
