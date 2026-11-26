<?php

declare(strict_types=1);

namespace App\Events\Pos;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

final class PosBatchCommittedEvent implements ShouldBroadcast, ShouldDispatchAfterCommit
{
    use Dispatchable, SerializesModels;

    /**
     * @param  list<string>  $committedClientUuids
     * @param  list<string>  $resolvedClientUuids
     */
    public function __construct(
        public readonly string $tenantId,
        public readonly string $deviceId,
        public readonly string $batchId,
        public readonly string $batchIdempotencyKey,
        public readonly string $status,
        public readonly array $committedClientUuids,
        public readonly array $resolvedClientUuids = [],
    ) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel("tenant.{$this->tenantId}.pos-device.{$this->deviceId}");
    }
}
