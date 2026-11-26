<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Symfony\Component\Uid\Uuid;

class TenantPaymentConfig extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'tenant_payment_configs';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'xendit_sub_account_id',
        'xendit_account_status',
        'is_qris_enabled',
        'is_va_enabled',
        'is_card_enabled',
        'split_fee_rule_id',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'is_qris_enabled' => 'boolean',
            'is_va_enabled' => 'boolean',
            'is_card_enabled' => 'boolean',
        ];
    }
}
