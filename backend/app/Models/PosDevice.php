<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

#[Hidden(['eoek_hash', 'device_token_hash'])]
class PosDevice extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'pos_devices';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'device_name',
        'device_fingerprint',
        'device_public_key',
        'public_key_thumbprint',
        'is_sandbox',
        'status',
        'last_shift_status',
        'pending_queue_count',
        'oldest_unsynced_tx_at',
        'last_synced_at',
        'token_expires_at',
        'eoek_hash',
        'eoek_last4',
        'eoek_version',
        'eoek_rotated_at',
        'app_version',
        'device_token_hash',
        'paired_by',
        'active_cashier_user_id',
        'decommissioned_by',
        'decommissioned_at',
        'decommission_reason',
        'expected_unreconciled_cash',
        'offline_lease_issued_at',
        'offline_lease_expires_at',
        'offline_lease_max_shifts',
        'offline_lease_signature',
        'verifiers_version',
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
            'is_sandbox' => 'boolean',
            'is_sample_data' => 'boolean',
            'pending_queue_count' => 'integer',
            'eoek_version' => 'integer',
            'verifiers_version' => 'integer',
            'offline_lease_max_shifts' => 'integer',
            'oldest_unsynced_tx_at' => 'datetime',
            'last_synced_at' => 'datetime',
            'token_expires_at' => 'datetime',
            'eoek_rotated_at' => 'datetime',
            'decommissioned_at' => 'datetime',
            'offline_lease_issued_at' => 'datetime',
            'offline_lease_expires_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function shifts(): HasMany
    {
        return $this->hasMany(PosShift::class, 'device_id');
    }

    public function activeCashier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'active_cashier_user_id');
    }
}
