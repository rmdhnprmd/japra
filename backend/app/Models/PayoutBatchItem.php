<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PayoutBatchItem extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'payout_batch_items';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'payout_batch_id',
        'tenant_id',
        'payroll_batch_item_id',
        'recipient_reference_id',
        'channel',
        'bank_code',
        'account_number',
        'account_holder_name',
        'amount',
        'xendit_disbursement_id',
        'external_reference',
        'status',
        'transfer_status',
        'provider_status',
        'provider_updated_at',
        'last_webhook_event_id',
        'failure_code',
        'failure_reason',
        'reversal_journal_entry_id',
        'idempotency_key',
        'retry_count',
        'disbursed_at',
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
            'retry_count' => 'integer',
            'disbursed_at' => 'datetime',
            'provider_updated_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function payoutBatch(): BelongsTo
    {
        return $this->belongsTo(PayoutBatch::class, 'payout_batch_id');
    }

    public function payrollBatchItem(): BelongsTo
    {
        return $this->belongsTo(PayrollBatchItem::class, 'payroll_batch_item_id');
    }
}
