<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\ApprovalItem;
use App\Models\CashBankAccount;
use App\Models\JournalEntryLine;

/**
 * Determines whether Chart of Account records are referenced by posted journals,
 * cash/bank accounts, or active/approved opening-balance / manual-journal approval items.
 */
final class CoaUsageChecker
{
    /** @var list<string> */
    private const APPROVAL_SUBJECT_TYPES = ['OPENING_BALANCE', 'MANUAL_JOURNAL'];

    /** @var list<string> */
    private const ACTIVE_APPROVAL_STATUSES = ['PENDING', 'ESCALATED', 'APPROVED', 'REQUEST_CHANGES'];

    /**
     * Batch-computes all COA IDs currently in use for a tenant (avoids N+1 queries on index).
     *
     * @return array<string, true>
     */
    public function usedAccountIds(string $tenantId): array
    {
        $used = [];

        $journalCoaIds = JournalEntryLine::query()
            ->where('tenant_id', $tenantId)
            ->distinct()
            ->pluck('coa_id');

        foreach ($journalCoaIds as $id) {
            if (is_string($id) && $id !== '') {
                $used[$id] = true;
            }
        }

        $cashBankCoaIds = CashBankAccount::query()
            ->where('tenant_id', $tenantId)
            ->distinct()
            ->pluck('coa_id');

        foreach ($cashBankCoaIds as $id) {
            if (is_string($id) && $id !== '') {
                $used[$id] = true;
            }
        }

        $payloads = ApprovalItem::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('subject_type', self::APPROVAL_SUBJECT_TYPES)
            ->whereIn('status', self::ACTIVE_APPROVAL_STATUSES)
            ->pluck('action_payload');

        foreach ($payloads as $payload) {
            if (! is_array($payload) || ! isset($payload['lines']) || ! is_array($payload['lines'])) {
                continue;
            }
            foreach ($payload['lines'] as $line) {
                $coaId = is_array($line) ? ($line['coa_id'] ?? null) : null;
                if (is_string($coaId) && $coaId !== '') {
                    $used[$coaId] = true;
                }
            }
        }

        return $used;
    }

    public function isUsed(string $tenantId, string $coaId): bool
    {
        if (JournalEntryLine::query()->where('tenant_id', $tenantId)->where('coa_id', $coaId)->exists()) {
            return true;
        }

        if (CashBankAccount::query()->where('tenant_id', $tenantId)->where('coa_id', $coaId)->exists()) {
            return true;
        }

        return ApprovalItem::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('subject_type', self::APPROVAL_SUBJECT_TYPES)
            ->whereIn('status', self::ACTIVE_APPROVAL_STATUSES)
            ->whereRaw(
                "EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(action_payload->'lines', '[]'::jsonb)) AS elem WHERE elem->>'coa_id' = ?)",
                [$coaId],
            )
            ->exists();
    }
}
