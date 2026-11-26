<?php

declare(strict_types=1);

namespace App\Events\Pos;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

final class PosPaymentReceivedEvent implements ShouldBroadcast, ShouldDispatchAfterCommit
{
    use Dispatchable, SerializesModels;

    public function __construct(
        public readonly string $tenantId,
        public readonly string $deviceId,
        public readonly string $intentId,
        public readonly string $paymentStatus,
        public readonly ?string $posOrderId = null,
        public readonly ?string $receiptNumber = null,
        public readonly bool $conflictDetected = false,
    ) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel("tenant.{$this->tenantId}.pos-device.{$this->deviceId}");
    }
}
