<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class ProjectMilestone extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'project_milestones';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'project_id',
        'milestone_code',
        'title',
        'description',
        'sequence_no',
        'due_date',
        'progress_pct',
        'billing_amount',
        'status',
        'deliverable_file_path',
        'deliverable_metadata',
        'deliverable_uploaded_by',
        'deliverable_uploaded_at',
        'billing_date',
        'billing_requested_by',
        'billing_requested_at',
        'approval_item_id',
        'approved_by',
        'approved_at',
        'sales_invoice_id',
        'invoiced_by',
        'invoiced_at',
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
            'sequence_no' => 'integer',
            'progress_pct' => 'integer',
            'billing_amount' => 'decimal:4',
            'due_date' => 'date',
            'billing_date' => 'date',
            'deliverable_metadata' => 'array',
            'deliverable_uploaded_at' => 'datetime',
            'billing_requested_at' => 'datetime',
            'approved_at' => 'datetime',
            'invoiced_at' => 'datetime',
            'is_sample_data' => 'boolean',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class, 'project_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function approvalItem(): BelongsTo
    {
        return $this->belongsTo(ApprovalItem::class, 'approval_item_id');
    }

    public function salesInvoice(): BelongsTo
    {
        return $this->belongsTo(SalesInvoice::class, 'sales_invoice_id');
    }

    public function deliverableUploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'deliverable_uploaded_by');
    }

    public function billingRequester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'billing_requested_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function invoicer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'invoiced_by');
    }
}
