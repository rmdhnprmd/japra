<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class ProjectTimesheetEntry extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'project_timesheet_entries';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'timesheet_id',
        'project_id',
        'milestone_id',
        'user_id',
        'work_date',
        'task_title',
        'activity_notes',
        'hours',
        'is_billable',
        'hourly_rate',
        'status',
        'sales_invoice_id',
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
            'work_date' => 'date',
            'hours' => 'decimal:2',
            'is_billable' => 'boolean',
            'hourly_rate' => 'decimal:4',
            'is_sample_data' => 'boolean',
        ];
    }

    public function timesheet(): BelongsTo
    {
        return $this->belongsTo(ProjectTimesheet::class, 'timesheet_id');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class, 'project_id');
    }

    public function milestone(): BelongsTo
    {
        return $this->belongsTo(ProjectMilestone::class, 'milestone_id');
    }

    public function worker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
