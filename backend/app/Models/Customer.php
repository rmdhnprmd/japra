<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Symfony\Component\Uid\Uuid;

class Customer extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'customers';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'code',
        'name',
        'contact_email',
        'phone_number',
        'tax_id_npwp',
        'payment_terms_days',
        'credit_limit',
        'address',
        'pending_credit_limit',
        'credit_limit_change_status',
        'pseudonym_id',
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
            'payment_terms_days' => 'integer',
            'is_sample_data' => 'boolean',
        ];
    }
}

