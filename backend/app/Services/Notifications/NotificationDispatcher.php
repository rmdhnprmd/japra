<?php

declare(strict_types=1);

namespace App\Services\Notifications;

use App\Events\Notifications\TenantNotificationCreatedEvent;
use App\Models\ApprovalItem;
use App\Models\TenantNotification;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Persists tenant-isolated in-app notifications within the active transaction
 * and dispatches after-commit Reverb broadcast events.
 */
final class NotificationDispatcher
{
    public const SCOPE_PERSONAL = 'PERSONAL';

    public const SCOPE_ROLE = 'ROLE';

    public const SCOPE_BRANCH = 'BRANCH';

    /**
     * @return list<string>
     */
    public function tenantAdminUserIds(string $tenantId, ?string $excludeUserId = null): array
    {
        return $this->queryActiveUserIdsByRoles($tenantId, ['TENANT_ADMIN', 'CO_ADMIN'], null, $excludeUserId);
    }

    /**
     * @return list<string>
     */
    public function branchManagerUserIds(string $tenantId, string $branchId, ?string $excludeUserId = null): array
    {
        return $this->branchRoleUserIds($tenantId, $branchId, ['BRANCH_MANAGER'], $excludeUserId);
    }

    /**
     * @param  list<string>  $roleCodes
     * @return list<string>
     */
    public function branchRoleUserIds(
        string $tenantId,
        string $branchId,
        array $roleCodes,
        ?string $excludeUserId = null,
    ): array {
        return $this->queryActiveUserIdsByRoles($tenantId, $roleCodes, $branchId, $excludeUserId);
    }

    /**
     * Returns all active users assigned to (or acting as BM in) a specific branch.
     *
     * @return list<string>
     */
    public function branchMemberUserIds(
        string $tenantId,
        string $branchId,
        ?string $excludeUserId = null,
        bool $includeTenantAdmins = false,
    ): array {
        $query = DB::table('users')
            ->where('tenant_id', $tenantId)
            ->where('status', 'ACTIVE')
            ->where(static function ($q) use ($branchId): void {
                $q->where('branch_id', $branchId)
                    ->orWhere('acting_as_bm_branch_id', $branchId);
            });

        if ($excludeUserId !== null && $excludeUserId !== '') {
            $query->where('id', '!=', $excludeUserId);
        }

        $memberIds = $query->pluck('id')
            ->map(static fn (mixed $id): string => (string) $id)
            ->all();

        if ($includeTenantAdmins) {
            $memberIds = array_merge($memberIds, $this->tenantAdminUserIds($tenantId, $excludeUserId));
        }

        return array_values(array_unique($memberIds));
    }

    /**
     * @return list<string>
     */
    public function activeDeputyUserIds(string $tenantId, ?string $excludeUserId = null): array
    {
        $now = now();

        $query = DB::table('deputy_assignments')
            ->join('users', 'users.id', '=', 'deputy_assignments.deputy_user_id')
            ->where('deputy_assignments.tenant_id', $tenantId)
            ->where('deputy_assignments.status', 'ACTIVE')
            ->where('deputy_assignments.starts_at', '<=', $now)
            ->where('deputy_assignments.ends_at', '>=', $now)
            ->where('users.tenant_id', $tenantId)
            ->where('users.status', 'ACTIVE');

        if ($excludeUserId !== null && $excludeUserId !== '') {
            $query->where('users.id', '!=', $excludeUserId);
        }

        return array_values(array_unique(
            $query->pluck('users.id')->map(static fn (mixed $id): string => (string) $id)->all(),
        ));
    }

    /**
     * @return list<string>
     */
    public function tierApproverUserIds(
        string $tenantId,
        int $tierLevel,
        ?string $branchId,
        ?string $excludeUserId = null,
    ): array {
        if ($tierLevel <= 1 && $branchId !== null && $branchId !== '') {
            return $this->branchManagerUserIds($tenantId, $branchId, $excludeUserId);
        }

        return array_values(array_unique(array_merge(
            $this->tenantAdminUserIds($tenantId, $excludeUserId),
            $this->activeDeputyUserIds($tenantId, $excludeUserId),
        )));
    }

    /**
     * @param  array{
     *     category: string,
     *     severity?: string,
     *     title: string,
     *     body: string,
     *     action_url?: ?string,
     *     target_type?: ?string,
     *     target_id?: ?string,
     *     metadata?: array<string, mixed>,
     *     is_sample_data?: bool,
     * }  $payload
     * @return list<string>
     */
    public function notifyBranchMembers(
        string $tenantId,
        string $branchId,
        array $payload,
        ?string $excludeUserId = null,
        bool $includeTenantAdmins = false,
    ): array {
        $recipientIds = $this->branchMemberUserIds($tenantId, $branchId, $excludeUserId, $includeTenantAdmins);
        if ($recipientIds === []) {
            return [];
        }

        $metadata = array_merge($payload['metadata'] ?? [], [
            'scope' => self::SCOPE_BRANCH,
            'branch_id' => $branchId,
        ]);

        return $this->notifyUsers($tenantId, $recipientIds, [
            ...$payload,
            'branch_id' => $branchId,
            'metadata' => $metadata,
        ]);
    }

    /**
     * @param  list<string>  $roleCodes
     * @param  array{
     *     category: string,
     *     severity?: string,
     *     title: string,
     *     body: string,
     *     branch_id?: ?string,
     *     action_url?: ?string,
     *     target_type?: ?string,
     *     target_id?: ?string,
     *     metadata?: array<string, mixed>,
     *     is_sample_data?: bool,
     * }  $payload
     * @return list<string>
     */
    public function notifyRoles(
        string $tenantId,
        array $roleCodes,
        array $payload,
        ?string $branchId = null,
        ?string $excludeUserId = null,
        bool $includeTenantAdmins = false,
    ): array {
        $recipientIds = $this->queryActiveUserIdsByRoles($tenantId, $roleCodes, $branchId, $excludeUserId);
        if ($includeTenantAdmins) {
            $recipientIds = array_values(array_unique(array_merge(
                $recipientIds,
                $this->tenantAdminUserIds($tenantId, $excludeUserId),
            )));
        }

        if ($recipientIds === []) {
            return [];
        }

        $metadata = array_merge($payload['metadata'] ?? [], [
            'scope' => self::SCOPE_ROLE,
        ]);

        return $this->notifyUsers($tenantId, $recipientIds, [
            ...$payload,
            'branch_id' => $payload['branch_id'] ?? $branchId,
            'metadata' => $metadata,
        ]);
    }

    /**
     * @param  list<string>  $userIds
     * @param  array{
     *     category: string,
     *     severity?: string,
     *     title: string,
     *     body: string,
     *     branch_id?: ?string,
     *     action_url?: ?string,
     *     target_type?: ?string,
     *     target_id?: ?string,
     *     metadata?: array<string, mixed>,
     *     is_sample_data?: bool,
     * }  $payload
     * @return list<string>
     */
    public function notifyUsers(string $tenantId, array $userIds, array $payload): array
    {
        $recipientIds = array_values(array_unique(array_filter(
            $userIds,
            static fn (string $id): bool => $id !== '',
        )));

        if ($recipientIds === []) {
            return [];
        }

        $now = now();
        $createdAtIso = $now->toIso8601String();
        $category = strtoupper($payload['category']);
        $severity = strtoupper($payload['severity'] ?? 'INFO');
        $title = mb_substr($payload['title'], 0, 180);
        $body = $payload['body'];
        $branchId = $payload['branch_id'] ?? null;
        $actionUrl = $payload['action_url'] ?? null;
        $targetType = $payload['target_type'] ?? null;
        $targetId = $payload['target_id'] ?? null;
        $rawMetadata = $payload['metadata'] ?? [];
        $scope = strtoupper((string) ($rawMetadata['scope'] ?? self::SCOPE_PERSONAL));
        $metadata = array_merge($rawMetadata, ['scope' => $scope]);
        $metadataJson = json_encode($metadata, JSON_THROW_ON_ERROR);
        $isSampleData = (bool) ($payload['is_sample_data'] ?? false);

        $rows = [];
        $notificationIds = [];

        foreach ($recipientIds as $userId) {
            $id = Uuid::v7()->toRfc4122();
            $notificationIds[] = $id;
            $rows[] = [
                'id' => $id,
                'tenant_id' => $tenantId,
                'user_id' => $userId,
                'branch_id' => $branchId,
                'category' => $category,
                'severity' => $severity,
                'title' => $title,
                'body' => $body,
                'action_url' => $actionUrl,
                'target_type' => $targetType,
                'target_id' => $targetId,
                'metadata' => $metadataJson,
                'is_sample_data' => $isSampleData,
                'read_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        TenantNotification::query()->insert($rows);

        foreach ($rows as $row) {
            TenantNotificationCreatedEvent::dispatch(
                tenantId: $tenantId,
                userId: $row['user_id'],
                notificationId: $row['id'],
                category: $category,
                severity: $severity,
                title: $title,
                actionUrl: $actionUrl,
                createdAt: $createdAtIso,
                scope: $scope,
            );
        }

        return $notificationIds;
    }

    /**
     * Notifies eligible tier approvers when an ApprovalItem enters PENDING or ESCALATED state.
     */
    public function notifyApprovalPending(
        string $tenantId,
        ApprovalItem $item,
        User $actor,
        bool $isResubmit = false,
        bool $isInFlightEscalation = false,
    ): void {
        $tierLevel = (int) $item->tier_level;
        $excludeUserId = $isInFlightEscalation ? $item->maker_user_id : $actor->id;
        $recipientIds = $this->tierApproverUserIds($tenantId, $tierLevel, $item->branch_id, $excludeUserId);

        if ($recipientIds === []) {
            return;
        }

        $ref = $item->subject_reference ?: $item->subject_type;
        if ($isInFlightEscalation) {
            $title = "Eskalasi Approval: {$ref}";
            $body = "Item {$ref} melampaui batas manajer dan dieskalasikan ke Tier 2 oleh {$actor->full_name}.";
        } elseif ($tierLevel >= 2) {
            $title = $isResubmit ? "Pengajuan Ulang Eskalasi: {$ref}" : "Perlu Keputusan Tier 2: {$ref}";
            $body = $item->subject_summary ?: "Dokumen {$ref} menunggu keputusan Tenant Admin / Deputy.";
        } else {
            $title = $isResubmit ? "Pengajuan Ulang Approval: {$ref}" : "Approval Cabang Baru: {$ref}";
            $body = $item->subject_summary ?: "Diajukan oleh {$actor->full_name} untuk pemeriksaan cabang.";
        }

        $this->notifyUsers($tenantId, $recipientIds, [
            'category' => 'APPROVAL',
            'severity' => $tierLevel >= 2 ? 'WARNING' : 'INFO',
            'title' => $title,
            'body' => $body,
            'branch_id' => $item->branch_id,
            'action_url' => '/approvals',
            'target_type' => 'approval_item',
            'target_id' => $item->id,
            'metadata' => [
                'scope' => self::SCOPE_ROLE,
                'subject_type' => $item->subject_type,
                'subject_reference' => $item->subject_reference,
                'tier_level' => $tierLevel,
                'status' => $item->status,
            ],
        ]);
    }

    /**
     * Notifies the original maker when an approver decides on their submission.
     */
    public function notifyApprovalDecided(
        string $tenantId,
        ApprovalItem $item,
        User $decider,
        string $newStatus,
        ?string $notes = null,
    ): void {
        if ($item->maker_user_id === '' || $item->maker_user_id === $decider->id) {
            return;
        }

        $ref = $item->subject_reference ?: $item->subject_type;
        [$severity, $title, $defaultBody] = match ($newStatus) {
            'APPROVED' => [
                'SUCCESS',
                "Approval Disetujui: {$ref}",
                "{$decider->full_name} menyetujui pengajuan {$ref}.",
            ],
            'REQUEST_CHANGES' => [
                'WARNING',
                "Perlu Revisi: {$ref}",
                "{$decider->full_name} meminta revisi pada {$ref}.",
            ],
            default => [
                'DANGER',
                "Approval Ditolak: {$ref}",
                "{$decider->full_name} menolak pengajuan {$ref}.",
            ],
        };

        $trimmedNotes = trim((string) $notes);
        $body = $trimmedNotes !== '' ? "{$defaultBody} Catatan: {$trimmedNotes}" : $defaultBody;

        $this->notifyUsers($tenantId, [$item->maker_user_id], [
            'category' => 'APPROVAL',
            'severity' => $severity,
            'title' => $title,
            'body' => $body,
            'branch_id' => $item->branch_id,
            'action_url' => '/approvals?tab=my_submissions',
            'target_type' => 'approval_item',
            'target_id' => $item->id,
            'metadata' => [
                'scope' => self::SCOPE_PERSONAL,
                'subject_type' => $item->subject_type,
                'subject_reference' => $item->subject_reference,
                'status' => $newStatus,
                'decided_by' => $decider->id,
            ],
        ]);
    }

    /**
     * @param  list<string>  $roleCodes
     * @return list<string>
     */
    private function queryActiveUserIdsByRoles(
        string $tenantId,
        array $roleCodes,
        ?string $branchId,
        ?string $excludeUserId,
    ): array {
        $query = DB::table('users')
            ->join('role_user', 'role_user.user_id', '=', 'users.id')
            ->join('roles', 'roles.id', '=', 'role_user.role_id')
            ->where('users.tenant_id', $tenantId)
            ->where('users.status', 'ACTIVE')
            ->whereIn('roles.code', $roleCodes);

        if ($branchId !== null && $branchId !== '') {
            $query->where(static function ($q) use ($branchId): void {
                $q->where('users.branch_id', $branchId)
                    ->orWhere('users.acting_as_bm_branch_id', $branchId);
            });
        }

        if ($excludeUserId !== null && $excludeUserId !== '') {
            $query->where('users.id', '!=', $excludeUserId);
        }

        return array_values(array_unique(
            $query->pluck('users.id')->map(static fn (mixed $id): string => (string) $id)->all(),
        ));
    }
}
