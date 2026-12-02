<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

use App\Models\ApprovalItem;

final class ActiveApprovalLoader
{
    /** @var list<string> */
    public const DEFAULT_STATUSES = ['PENDING', 'PENDING_APPROVAL', 'IN_REVIEW'];

    /**
     * Eagerly loads the latest active ApprovalItem per "{SUBJECT_TYPE}:{subject_id}".
     *
     * @param  list<string>  $subjectTypes
     * @param  list<string|null>  $subjectIds
     * @param  list<string>  $statuses
     * @return array<string, ApprovalItem>
     */
    public function load(
        string $tenantId,
        array $subjectTypes,
        array $subjectIds,
        array $statuses = self::DEFAULT_STATUSES,
    ): array {
        $ids = array_values(array_unique(array_filter(
            $subjectIds,
            static fn (?string $id): bool => $id !== null && $id !== '',
        )));

        if ($ids === [] || $subjectTypes === [] || $statuses === []) {
            return [];
        }

        $items = ApprovalItem::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('subject_type', $subjectTypes)
            ->whereIn('subject_id', $ids)
            ->whereIn('status', $statuses)
            ->orderByDesc('created_at')
            ->get();

        $map = [];
        foreach ($items as $item) {
            $key = sprintf('%s:%s', strtoupper((string) $item->subject_type), (string) $item->subject_id);
            if (! isset($map[$key])) {
                $map[$key] = $item;
            }
        }

        return $map;
    }
}
