<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class CashBankAccount extends Model
{
    use BelongsToTenant, HasUuids;

    public const CREATED_AT = null;

    protected $table = 'cash_bank_accounts';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'coa_id',
        'name',
        'account_type',
        'bank_name',
        'account_number',
        'currency_code',
        'balance',
        'is_active',
        'last_reconciled_at',
        'last_reconciled_balance',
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
            'last_reconciled_at' => 'datetime',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(ChartOfAccount::class, 'coa_id');
    }
}
