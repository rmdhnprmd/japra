<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Symfony\Component\Uid\Uuid;

class ChartOfAccount extends Model
{
    use BelongsToTenant, HasUuids;

    public $timestamps = false;

    protected $table = 'chart_of_accounts';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'code',
        'name',
        'account_type',
        'is_interbranch_clearing',
        'is_system_account',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'is_interbranch_clearing' => 'boolean',
            'is_system_account' => 'boolean',
        ];
    }
}
