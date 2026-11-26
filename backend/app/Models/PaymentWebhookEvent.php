<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Symfony\Component\Uid\Uuid;

class PaymentWebhookEvent extends Model
{
    use HasUuids;

    public const UPDATED_AT = null;

    protected $table = 'payment_webhook_events';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'provider',
        'event_id',
        'event_type',
        'resolved_tenant_id',
        'payload',
        'status',
        'failure_reason',
        'processed_at',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'payload' => 'array',
            'processed_at' => 'datetime',
        ];
    }
}
