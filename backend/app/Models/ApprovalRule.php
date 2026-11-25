<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Symfony\Component\Uid\Uuid;

class ApprovalRule extends Model
{
    use BelongsToTenant, HasUuids;

    public const CREATED_AT = null;

    protected $table = 'approval_rules';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'transaction_type',
        'manager_limit',
        'hard_cap',
        'branch_sla_business_days',
        'ta_sla_business_days',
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
            'branch_sla_business_days' => 'integer',
            'ta_sla_business_days' => 'integer',
        ];
    }
}

