<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

/**
 * Temporary Deputy Approver delegation (PRD 02 §5.2, PRD 14 §4, PRD 16 §2.3).
 */
class DeputyAssignment extends Model
{
    use BelongsToTenant, HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'deputy_assignments';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'delegator_admin_id',
        'deputy_user_id',
        'starts_at',
        'ends_at',
        'grant_payroll_final',
        'grant_bank_settlement',
        'status',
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
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'grant_payroll_final' => 'boolean',
            'grant_bank_settlement' => 'boolean',
        ];
    }

    public function delegator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'delegator_admin_id');
    }

    public function deputy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'deputy_user_id');
    }

    /**
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeCurrentlyActive(Builder $query): Builder
    {
        $now = now();

        return $query
            ->whereIn('status', ['ACTIVE', 'SCHEDULED'])
            ->where('starts_at', '<=', $now)
            ->where('ends_at', '>=', $now);
    }

    public function isEffectivelyActive(): bool
    {
        $now = now();

        return in_array($this->status, ['ACTIVE', 'SCHEDULED'], true)
            && $this->starts_at !== null
            && $this->ends_at !== null
            && $this->starts_at->lte($now)
            && $this->ends_at->gte($now);
    }
}

