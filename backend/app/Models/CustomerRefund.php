<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

/**
 * Customer refund disbursement request consuming Customer Overpayment Liability (2115) after approval.
 */
class CustomerRefund extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'customer_refunds';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'customer_id',
        'refund_number',
        'cash_bank_account_id',
        'amount',
        'refund_date',
        'transfer_reference',
        'payment_proof_attachment_key',
        'reason',
        'notes',
        'status',
        'source_breakdown',
        'approval_item_id',
        'journal_entry_id',
        'requested_by',
        'approved_by',
        'approved_at',
        'posted_at',
        'rejection_reason',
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
            'refund_date' => 'date',
            'source_breakdown' => 'array',
            'approved_at' => 'datetime',
            'posted_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'customer_id')->withTrashed();
    }

    public function cashBankAccount(): BelongsTo
    {
        return $this->belongsTo(CashBankAccount::class, 'cash_bank_account_id');
    }

    public function approvalItem(): BelongsTo
    {
        return $this->belongsTo(ApprovalItem::class, 'approval_item_id');
    }

    public function journalEntry(): BelongsTo
    {
        return $this->belongsTo(JournalEntry::class, 'journal_entry_id');
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }
}
