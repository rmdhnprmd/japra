<?php

declare(strict_types=1);

namespace App\Events\Notifications;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Broadcasts newly committed ERP notifications to the recipient's private Reverb channel.
 */
final class TenantNotificationCreatedEvent implements ShouldBroadcast, ShouldDispatchAfterCommit
{
    use Dispatchable, SerializesModels;

    public function __construct(
        public readonly string $tenantId,
        public readonly string $userId,
        public readonly string $notificationId,
        public readonly string $category,
        public readonly string $severity,
        public readonly string $title,
        public readonly ?string $actionUrl,
        public readonly string $createdAt,
        public readonly string $scope = 'PERSONAL',
    ) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel("tenant.{$this->tenantId}.user.{$this->userId}");
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'id' => $this->notificationId,
            'category' => $this->category,
            'severity' => $this->severity,
            'scope' => $this->scope,
            'title' => $this->title,
            'action_url' => $this->actionUrl,
            'created_at' => $this->createdAt,
        ];
    }
}
