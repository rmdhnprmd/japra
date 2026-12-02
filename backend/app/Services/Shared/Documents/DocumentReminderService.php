<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

use App\Models\Tenant;
use App\Models\TenantNotification;
use App\Models\User;
use App\Services\Notifications\NotificationDispatcher;
use Carbon\CarbonInterface;
use Symfony\Component\HttpFoundation\Response;

/**
 * Reusable manual document reminder service backed by the existing tenant-isolated
 * notifications table (zero DB migration, 4-hour cooldown per canonical document + stage).
 */
final class DocumentReminderService
{
    public const COOLDOWN_MINUTES = 240;

    public const NOTIFICATION_CATEGORY = 'APPROVAL';

    public const NOTIFICATION_KIND = 'document_reminder';

    public function __construct(
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * Computes the additive DocumentTraceReminderDto state for a trace step.
     *
     * @return ?array{
     *   can_remind: bool,
     *   document_type: string,
     *   document_id: string,
     *   stage_key: string,
     *   cooldown_minutes: int,
     *   next_available_at: ?string,
     *   last_reminded_at: ?string,
     *   last_reminded_by: ?string
     * }
     */
    public function getReminderState(
        string $tenantId,
        string $documentType,
        string $documentId,
        string $stageKey,
        ?User $viewer,
        ?DocumentResponsibilityResult $responsibility,
    ): ?array {
        if (! $responsibility instanceof DocumentResponsibilityResult || $responsibility->totalEligibleCount === 0) {
            return null;
        }

        $latest = $this->findLatestReminder($tenantId, $documentType, $documentId, $stageKey);
        $lastRemindedAt = $latest?->created_at;
        $lastRemindedBy = is_array($latest?->metadata) && isset($latest->metadata['reminded_by_name'])
            ? (string) $latest->metadata['reminded_by_name']
            : null;

        $nextAvailableAt = $this->computeNextAvailableAt($lastRemindedAt);

        $otherRecipientIds = $viewer instanceof User
            ? array_values(array_filter(
                $responsibility->eligibleUserIds,
                static fn (string $id): bool => $id !== $viewer->id,
            ))
            : [];

        $canRemind = $viewer instanceof User
            && $otherRecipientIds !== []
            && $nextAvailableAt === null;

        return [
            'can_remind' => $canRemind,
            'document_type' => $documentType,
            'document_id' => $documentId,
            'stage_key' => $stageKey,
            'cooldown_minutes' => self::COOLDOWN_MINUTES,
            'next_available_at' => $nextAvailableAt?->toIso8601String(),
            'last_reminded_at' => $lastRemindedAt?->toIso8601String(),
            'last_reminded_by' => $lastRemindedBy,
        ];
    }

    /**
     * Validates cooldown & recipient eligibility server-side, dispatches real-time
     * in-app notifications, and returns the updated DocumentTraceReminderDto state.
     *
     * @return array{
     *   ok: true,
     *   recipient_count: int,
     *   reminder: array{
     *     can_remind: bool,
     *     document_type: string,
     *     document_id: string,
     *     stage_key: string,
     *     cooldown_minutes: int,
     *     next_available_at: ?string,
     *     last_reminded_at: ?string,
     *     last_reminded_by: ?string
     *   }
     * }|array{
     *   ok: false,
     *   status: int,
     *   error: string,
     *   message: string,
     *   next_available_at?: ?string
     * }
     */
    public function sendReminder(
        Tenant $tenant,
        User $actor,
        DocumentReminderTarget $target,
    ): array {
        $recipientIds = array_values(array_filter(
            $target->responsibility->eligibleUserIds,
            static fn (string $id): bool => $id !== $actor->id,
        ));

        if ($recipientIds === []) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'NO_ELIGIBLE_RECIPIENTS',
                'message' => 'There are no other eligible team members to remind for this stage.',
            ];
        }

        $latest = $this->findLatestReminder(
            tenantId: $tenant->id,
            documentType: $target->documentType,
            documentId: $target->documentId,
            stageKey: $target->stageKey,
        );

        $existingNextAvailable = $this->computeNextAvailableAt($latest?->created_at);
        if ($existingNextAvailable !== null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_TOO_MANY_REQUESTS,
                'error' => 'REMINDER_COOLDOWN_ACTIVE',
                'message' => 'A reminder was already sent recently for this stage. Please wait until the cooldown expires.',
                'next_available_at' => $existingNextAvailable->toIso8601String(),
            ];
        }

        $now = now();
        $nextAvailableAt = $now->copy()->addMinutes(self::COOLDOWN_MINUTES);

        $this->notifications->notifyUsers($tenant->id, $recipientIds, [
            'category' => self::NOTIFICATION_CATEGORY,
            'severity' => 'WARNING',
            'title' => sprintf('Reminder: %s — %s', $target->actionLabel, $target->documentNumber),
            'body' => sprintf(
                '%s reminded you to complete %s for %s.',
                $actor->full_name,
                $target->actionLabel,
                $target->documentNumber,
            ),
            'branch_id' => $target->branchId,
            'action_url' => $target->actionUrl,
            'target_type' => $target->documentType,
            'target_id' => $target->documentId,
            'metadata' => [
                'kind' => self::NOTIFICATION_KIND,
                'stage_key' => $target->stageKey,
                'action_label' => $target->actionLabel,
                'reminded_by_user_id' => $actor->id,
                'reminded_by_name' => $actor->full_name,
                'scope' => NotificationDispatcher::SCOPE_PERSONAL,
            ],
        ]);

        return [
            'ok' => true,
            'recipient_count' => count($recipientIds),
            'reminder' => [
                'can_remind' => false,
                'document_type' => $target->documentType,
                'document_id' => $target->documentId,
                'stage_key' => $target->stageKey,
                'cooldown_minutes' => self::COOLDOWN_MINUTES,
                'next_available_at' => $nextAvailableAt->toIso8601String(),
                'last_reminded_at' => $now->toIso8601String(),
                'last_reminded_by' => $actor->full_name,
            ],
        ];
    }

    private function findLatestReminder(
        string $tenantId,
        string $documentType,
        string $documentId,
        string $stageKey,
    ): ?TenantNotification {
        return TenantNotification::query()
            ->where('tenant_id', $tenantId)
            ->where('category', self::NOTIFICATION_CATEGORY)
            ->where('target_type', $documentType)
            ->where('target_id', $documentId)
            ->where('metadata->kind', self::NOTIFICATION_KIND)
            ->where('metadata->stage_key', $stageKey)
            ->orderByDesc('created_at')
            ->first();
    }

    private function computeNextAvailableAt(?CarbonInterface $lastRemindedAt): ?CarbonInterface
    {
        if (! $lastRemindedAt instanceof CarbonInterface) {
            return null;
        }

        $candidate = $lastRemindedAt->copy()->addMinutes(self::COOLDOWN_MINUTES);

        return $candidate->isFuture() ? $candidate : null;
    }
}
