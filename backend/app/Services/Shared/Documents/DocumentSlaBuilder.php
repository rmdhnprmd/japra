<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

use App\Models\ApprovalItem;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;

/**
 * Reusable serializer that converts an ApprovalItem into a standardized DocumentSlaDto payload
 * consumed by both /approvals and every ERP module detail page via DocumentTraceDto.
 */
final class DocumentSlaBuilder
{
    /** @var list<string> */
    private const ACTIVE_STATUSES = ['PENDING', 'PENDING_APPROVAL', 'IN_REVIEW', 'ESCALATED', 'REQUEST_CHANGES'];

    /** @var list<string> */
    private const TERMINAL_STATUSES = ['APPROVED', 'REJECTED', 'CANCELLED'];

    private const AT_RISK_HOURS_THRESHOLD = 4;

    private const AT_RISK_ELAPSED_PERCENT = 75;

    /**
     * @return array<string, mixed>
     */
    public function fromApprovalItem(
        ApprovalItem $item,
        ?string $fallbackTimezone = null,
        ?string $approvalHref = null,
        ?CarbonInterface $now = null,
    ): array {
        $item->loadMissing(['branch:id,timezone']);

        $current = $now ?? Carbon::now();
        $status = strtoupper((string) $item->status);
        $startedAt = $item->first_submitted_at ?? $item->created_at;
        $dueAt = $item->sla_due_at;
        $pausedAt = $item->sla_paused_at;
        $decidedAt = $item->decided_at;

        $isTerminal = in_array($status, self::TERMINAL_STATUSES, true);
        $isPaused = ! $isTerminal && ($pausedAt !== null || $status === 'REQUEST_CHANGES');
        $isActive = ! $isTerminal;

        $referenceNow = $isPaused && $pausedAt !== null ? $pausedAt : $current;
        $isOverdue = $isActive && ! $isPaused && $dueAt !== null && $dueAt->lt($current);

        $totalWindowSeconds = ($startedAt !== null && $dueAt !== null)
            ? max(1, (int) $startedAt->diffInSeconds($dueAt, false))
            : null;

        $remainingSeconds = (! $isTerminal && $dueAt !== null)
            ? (int) $referenceNow->diffInSeconds($dueAt, false)
            : null;

        $elapsedPercent = $this->computeElapsedPercent(
            startedAt: $startedAt,
            dueAt: $dueAt,
            referenceNow: $isTerminal ? ($decidedAt ?? $current) : $referenceNow,
            totalWindowSeconds: $totalWindowSeconds,
        );

        $slaState = $this->resolveSlaState(
            status: $status,
            isTerminal: $isTerminal,
            isPaused: $isPaused,
            isOverdue: $isOverdue,
            dueAt: $dueAt,
            decidedAt: $decidedAt,
            remainingSeconds: $remainingSeconds,
            elapsedPercent: $elapsedPercent,
        );

        $tierLevel = max(1, (int) $item->tier_level);
        $timezone = $item->branch?->timezone
            ?: ($fallbackTimezone ?: 'Asia/Jakarta');

        return [
            'approval_item_id' => $item->id,
            'approval_href' => $approvalHref ?? '/approvals/'.$item->id,
            'subject_type' => (string) $item->subject_type,
            'status' => $status,
            'tier_level' => $tierLevel,
            'approver_label' => $tierLevel >= 2 ? 'Tenant Admin / Deputy' : 'Branch Manager',
            'sla_state' => $slaState,
            'started_at' => $startedAt?->toIso8601String(),
            'sla_due_at' => $dueAt?->toIso8601String(),
            'sla_paused_at' => $pausedAt?->toIso8601String(),
            'decided_at' => $decidedAt?->toIso8601String(),
            'timezone' => $timezone,
            'remaining_seconds' => $remainingSeconds,
            'total_window_seconds' => $totalWindowSeconds,
            'elapsed_percent' => $elapsedPercent,
            'is_active' => $isActive,
            'is_overdue' => $isOverdue,
        ];
    }

    /**
     * Resolves the most relevant ApprovalItem SLA for a given document.
     * Active approvals take precedence over historical terminal approvals.
     *
     * @param  list<string>  $subjectTypes
     * @return array<string, mixed>|null
     */
    public function resolveForDocument(
        string $tenantId,
        array $subjectTypes,
        ?string $subjectId,
        ?string $fallbackTimezone = null,
    ): ?array {
        if ($tenantId === '' || $subjectTypes === [] || $subjectId === null || $subjectId === '') {
            return null;
        }

        $items = ApprovalItem::query()
            ->with(['branch:id,timezone'])
            ->where('tenant_id', $tenantId)
            ->whereIn('subject_type', $subjectTypes)
            ->where('subject_id', $subjectId)
            ->orderByDesc('created_at')
            ->limit(10)
            ->get();

        if ($items->isEmpty()) {
            return null;
        }

        $selected = $items->first(
            static fn (ApprovalItem $item): bool => in_array(strtoupper((string) $item->status), self::ACTIVE_STATUSES, true),
        ) ?? $items->first();

        return $selected instanceof ApprovalItem
            ? $this->fromApprovalItem($selected, $fallbackTimezone)
            : null;
    }

    /**
     * Resolves SLA directly by ApprovalItem primary ID (e.g., posted MANUAL_JOURNAL entries).
     *
     * @return array<string, mixed>|null
     */
    public function resolveByApprovalId(
        string $tenantId,
        ?string $approvalId,
        ?string $fallbackTimezone = null,
    ): ?array {
        if ($tenantId === '' || $approvalId === null || $approvalId === '') {
            return null;
        }

        $item = ApprovalItem::query()
            ->with(['branch:id,timezone'])
            ->where('tenant_id', $tenantId)
            ->where('id', $approvalId)
            ->first();

        return $item instanceof ApprovalItem
            ? $this->fromApprovalItem($item, $fallbackTimezone)
            : null;
    }

    private function computeElapsedPercent(
        ?CarbonInterface $startedAt,
        ?CarbonInterface $dueAt,
        CarbonInterface $referenceNow,
        ?int $totalWindowSeconds,
    ): int {
        if ($startedAt === null || $dueAt === null || $totalWindowSeconds === null || $totalWindowSeconds <= 0) {
            return 0;
        }

        $elapsedSeconds = max(0, (int) $startedAt->diffInSeconds($referenceNow, false));
        $percent = (int) round(($elapsedSeconds / $totalWindowSeconds) * 100);

        return max(0, min(100, $percent));
    }

    private function resolveSlaState(
        string $status,
        bool $isTerminal,
        bool $isPaused,
        bool $isOverdue,
        ?CarbonInterface $dueAt,
        ?CarbonInterface $decidedAt,
        ?int $remainingSeconds,
        int $elapsedPercent,
    ): string {
        if ($status === 'CANCELLED') {
            return 'cancelled';
        }

        if ($isTerminal) {
            if ($dueAt !== null && $decidedAt !== null && $decidedAt->gt($dueAt)) {
                return 'completed_overdue';
            }

            return 'completed_on_time';
        }

        if ($isPaused) {
            return 'paused';
        }

        if ($isOverdue) {
            return 'breached';
        }

        $withinHoursThreshold = $remainingSeconds !== null
            && $remainingSeconds <= self::AT_RISK_HOURS_THRESHOLD * 3600;
        $withinPercentThreshold = $dueAt !== null && $elapsedPercent >= self::AT_RISK_ELAPSED_PERCENT;

        if ($withinHoursThreshold || $withinPercentThreshold) {
            return 'at_risk';
        }

        return 'on_track';
    }
}
