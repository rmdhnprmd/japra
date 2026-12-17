<?php

declare(strict_types=1);

namespace App\Events\Approvals;

use App\Models\ApprovalItem;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Broadcasts lightweight approval state changes (without sensitive financials/PII)
 * to authorized tenant approvers and the item's maker so the Approval Inbox refreshes in real time.
 */
final class ApprovalItemUpdatedEvent implements ShouldBroadcast, ShouldDispatchAfterCommit
{
    use Dispatchable, SerializesModels;

    public function __construct(
        public readonly string $tenantId,
        public readonly string $approvalItemId,
        public readonly string $branchId,
        public readonly string $makerUserId,
        public readonly int $tierLevel,
        public readonly string $status,
        public readonly string $eventAction,
        public readonly int $version,
        public readonly string $updatedAt,
    ) {}

    public static function fromItem(ApprovalItem $item, string $eventAction): self
    {
        return new self(
            tenantId: (string) $item->tenant_id,
            approvalItemId: (string) $item->id,
            branchId: (string) $item->branch_id,
            makerUserId: (string) $item->maker_user_id,
            tierLevel: (int) $item->tier_level,
            status: (string) $item->status,
            eventAction: $eventAction,
            version: (int) $item->version,
            updatedAt: ($item->updated_at ?? now())->toIso8601String(),
        );
    }

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        $channels = [
            new PrivateChannel("tenant.{$this->tenantId}.approvals"),
        ];

        if ($this->makerUserId !== '') {
            $channels[] = new PrivateChannel("tenant.{$this->tenantId}.user.{$this->makerUserId}");
        }

        return $channels;
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'approval_item_id' => $this->approvalItemId,
            'branch_id' => $this->branchId,
            'tier_level' => $this->tierLevel,
            'status' => $this->status,
            'event_action' => $this->eventAction,
            'version' => $this->version,
            'updated_at' => $this->updatedAt,
        ];
    }
}
