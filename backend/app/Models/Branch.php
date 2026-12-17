<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class Branch extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'branches';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'business_unit_id',
        'code',
        'name',
        'address',
        'phone_number',
        'timezone',
        'tax_scheme',
        'service_charge_rate',
        'is_tax_inclusive',
        'active_modules',
        'active_roles',
        'offline_sales_limit_hours',
        'use_bins',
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
            'is_tax_inclusive' => 'boolean',
            'use_bins' => 'boolean',
            'active_modules' => 'array',
            'active_roles' => 'array',
            'offline_sales_limit_hours' => 'integer',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class, 'tenant_id');
    }

    public function businessUnit(): BelongsTo
    {
        return $this->belongsTo(BusinessUnit::class, 'business_unit_id');
    }
}
