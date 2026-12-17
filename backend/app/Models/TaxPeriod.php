<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class TaxPeriod extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'tax_periods';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'period_ym',
        'tax_type',
        'status',
        'vat_output_dpp',
        'vat_output_tax',
        'vat_input_creditable_dpp',
        'vat_input_creditable_tax',
        'vat_input_non_creditable_tax',
        'prior_period_compensation',
        'net_vat_payable',
        'carry_forward_amount',
        'bpe_number',
        'ntpn_number',
        'submitted_by',
        'submitted_at',
        'notes',
        'metadata_json',
        'created_by',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'submitted_at' => 'datetime',
            'metadata_json' => 'array',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }
}
