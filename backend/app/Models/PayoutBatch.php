<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class PayoutBatch extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'payout_batches';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'payroll_batch_id',
        'cash_bank_account_id',
        'channel',
        'bank_export_format',
        'exported_at',
        'exported_by',
        'manual_confirmed_at',
        'manual_confirmed_by',
        'manual_transfer_reference',
        'batch_reference',
        'source_type',
        'total_recipients',
        'total_amount',
        'total_fee',
        'status',
        'authorized_by_user_id',
        'secondary_oversight_token',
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
            'total_recipients' => 'integer',
            'exported_at' => 'datetime',
            'manual_confirmed_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function payrollBatch(): BelongsTo
    {
        return $this->belongsTo(PayrollBatch::class, 'payroll_batch_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PayoutBatchItem::class, 'payout_batch_id');
    }
}
