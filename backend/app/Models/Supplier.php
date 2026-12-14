<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Symfony\Component\Uid\Uuid;

class Supplier extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    protected $table = 'suppliers';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'code',
        'name',
        'avatar_data_url',
        'pic_name',
        'contact_email',
        'phone_number',
        'tax_id_npwp',
        'address',
        'payment_terms_days',
        'bank_code',
        'bank_account_number',
        'bank_account_holder',
        'pending_bank_payload',
        'bank_change_status',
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
            'pending_bank_payload' => 'array',
            'is_sample_data' => 'boolean',
        ];
    }
}
