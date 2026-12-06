<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class AssetMaintenanceSchedule extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'asset_maintenance_schedules';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'asset_id',
        'schedule_code',
        'title',
        'maintenance_type',
        'interval_days',
        'next_due_date',
        'last_performed_date',
        'estimated_cost',
        'vendor_name',
        'status',
        'notes',
        'created_by',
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
            'interval_days' => 'integer',
            'next_due_date' => 'date',
            'last_performed_date' => 'date',
            'estimated_cost' => 'decimal:4',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function asset(): BelongsTo
    {
        return $this->belongsTo(FixedAsset::class, 'asset_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function tickets(): HasMany
    {
        return $this->hasMany(AssetMaintenanceTicket::class, 'schedule_id');
    }
}
