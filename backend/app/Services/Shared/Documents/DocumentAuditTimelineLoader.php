<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

use App\Models\ApprovalItem;
use Illuminate\Support\Collection;

/**
 * Loads the chronological approval/escalation audit timeline for a document
 * from all associated ApprovalItems (any status), matching ApprovalTimelineEntryDto.
 */
final class DocumentAuditTimelineLoader
{
    /**
     * @param  list<string>  $subjectTypes
     * @return list<array{action: string, actor_name: string, role: string, at: string, notes: ?string}>
     */
    public function loadForSubject(string $tenantId, array $subjectTypes, string $subjectId): array
    {
        if ($subjectTypes === [] || $subjectId === '') {
            return [];
        }

        $items = ApprovalItem::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('subject_type', $subjectTypes)
            ->where('subject_id', $subjectId)
            ->orderBy('created_at')
            ->get(['id', 'timeline']);

        return $this->extractSortedEntries($items);
    }

    /**
     * Loads the timeline directly by ApprovalItem primary IDs (e.g. posted MANUAL_JOURNAL entries
     * whose JournalEntry.source_id stores the originating ApprovalItem.id).
     *
     * @param  list<string>  $approvalItemIds
     * @return list<array{action: string, actor_name: string, role: string, at: string, notes: ?string}>
     */
    public function loadByApprovalIds(string $tenantId, array $approvalItemIds): array
    {
        $ids = array_values(array_unique(array_filter(
            $approvalItemIds,
            static fn (mixed $id): bool => is_string($id) && trim($id) !== '',
        )));

        if ($ids === []) {
            return [];
        }

        $items = ApprovalItem::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $ids)
            ->orderBy('created_at')
            ->get(['id', 'timeline']);

        return $this->extractSortedEntries($items);
    }

    /**
     * @param  Collection<int, ApprovalItem>  $items
     * @return list<array{action: string, actor_name: string, role: string, at: string, notes: ?string}>
     */
    private function extractSortedEntries(Collection $items): array
    {
        $entries = [];
        foreach ($items as $item) {
            if (! is_array($item->timeline)) {
                continue;
            }

            foreach ($item->timeline as $raw) {
                if (! is_array($raw)) {
                    continue;
                }

                $action = trim((string) ($raw['action'] ?? ''));
                $at = trim((string) ($raw['at'] ?? ''));
                if ($action === '' || $at === '') {
                    continue;
                }

                $notes = isset($raw['notes']) && trim((string) $raw['notes']) !== ''
                    ? (string) $raw['notes']
                    : null;

                $entries[] = [
                    'action' => $action,
                    'actor_name' => (string) ($raw['actor_name'] ?? 'Staff'),
                    'role' => (string) ($raw['role'] ?? 'STAFF'),
                    'at' => $at,
                    'notes' => $notes,
                ];
            }
        }

        usort($entries, static fn (array $a, array $b): int => strcmp($a['at'], $b['at']));

        return array_values($entries);
    }
}
