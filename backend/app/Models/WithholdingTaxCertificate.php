<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class WithholdingTaxCertificate extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'withholding_tax_certificates';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'period_ym',
        'direction',
        'tax_category',
        'tax_mapping_id',
        'tax_object_code',
        'certificate_number',
        'certificate_date',
        'counterparty_type',
        'counterparty_id',
        'counterparty_name',
        'counterparty_npwp',
        'source_type',
        'source_id',
        'dpp_amount',
        'tax_rate',
        'tax_amount',
        'status',
        'notes',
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
            'certificate_date' => 'date',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function mapping(): BelongsTo
    {
        return $this->belongsTo(TaxMapping::class, 'tax_mapping_id');
    }
}
