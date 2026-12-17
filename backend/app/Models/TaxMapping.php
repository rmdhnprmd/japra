<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class TaxMapping extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'tax_mappings';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'code',
        'name',
        'tax_category',
        'tax_object_code',
        'rate_npwp',
        'rate_non_npwp',
        'coa_payable_id',
        'coa_prepaid_id',
        'is_active',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function payableAccount(): BelongsTo
    {
        return $this->belongsTo(ChartOfAccount::class, 'coa_payable_id');
    }

    public function prepaidAccount(): BelongsTo
    {
        return $this->belongsTo(ChartOfAccount::class, 'coa_prepaid_id');
    }
}
