<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class PosShift extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'pos_shifts';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'device_id',
        'cashier_user_id',
        'client_generated_uuid',
        'shift_number',
        'is_cover_shift',
        'cover_shift_reason',
        'cover_shift_expires_at',
        'opening_cash_float',
        'expected_closing_cash',
        'actual_closing_cash',
        'closing_cash_variance',
        'variance_resolution',
        'variance_journal_entry_id',
        'shortage_claim_id',
        'approval_item_id',
        'status',
        'opened_at',
        'closed_at',
        'closed_by',
        'close_notes',
        'offline_closed',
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
            'opening_cash_float' => 'float',
            'expected_closing_cash' => 'float',
            'actual_closing_cash' => 'float',
            'closing_cash_variance' => 'float',
            'is_cover_shift' => 'boolean',
            'offline_closed' => 'boolean',
            'is_sample_data' => 'boolean',
            'opened_at' => 'datetime',
            'closed_at' => 'datetime',
            'cover_shift_expires_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(PosDevice::class, 'device_id');
    }

    public function cashier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cashier_user_id');
    }

    public function closer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function events(): HasMany
    {
        return $this->hasMany(PosShiftEvent::class, 'pos_shift_id');
    }

    public function orders(): HasMany
    {
        return $this->hasMany(PosOrder::class, 'pos_shift_id');
    }
}
