<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;

final class ApprovalTimelineRecorder
{
    /**
     * Appends an event entry to an ApprovalItem's timeline JSON array.
     *
     * @param  array<string, mixed>  $entry
     * @return list<array<string, mixed>>
     */
    public function append(ApprovalItem $item, array $entry): array
    {
        $timeline = is_array($item->timeline) ? array_values($item->timeline) : [];
        $timeline[] = $entry;

        return $timeline;
    }

    /**
     * Builds the initial submission timeline array.
     *
     * @param  array<string, mixed>  $entry
     * @return list<array<string, mixed>>
     */
    public function initial(array $entry): array
    {
        return [$entry];
    }
}

