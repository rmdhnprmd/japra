<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PosPaymentChannel extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'pos_payment_channels';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'branch_id',
        'code',
        'name',
        'payment_method',
        'card_type',
        'clearing_coa_id',
        'settlement_coa_id',
        'mdr_expense_coa_id',
        'mdr_rate_pct',
        'requires_edc_details',
        'bank_name',
        'terminal_tid',
        'is_active',
        'sort_order',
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
            'mdr_rate_pct' => 'float',
            'requires_edc_details' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
            'is_sample_data' => 'boolean',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function clearingCoa(): BelongsTo
    {
        return $this->belongsTo(ChartOfAccount::class, 'clearing_coa_id');
    }

    public function settlementCoa(): BelongsTo
    {
        return $this->belongsTo(ChartOfAccount::class, 'settlement_coa_id');
    }

    public function mdrExpenseCoa(): BelongsTo
    {
        return $this->belongsTo(ChartOfAccount::class, 'mdr_expense_coa_id');
    }
}
