<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

use App\Models\ApprovalItem;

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
