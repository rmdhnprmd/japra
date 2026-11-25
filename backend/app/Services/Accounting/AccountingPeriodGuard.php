<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Data\StructuredBlockPayload;
use App\Enums\PeriodLockErrorCode;
use App\Enums\RuleCode;
use App\Models\AccountingPeriod;
use Carbon\CarbonInterface;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces Branch Accounting Period Lock & 48-hour Reopen Window before any GL / inventory posting (PRD 05 & PRD 18).
 */
final class AccountingPeriodGuard
{
    /**
     * @return array{ok: true}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function assertPostingAllowed(string $tenantId, string $branchId, CarbonInterface $postingDate): array
    {
        $yearMonth = $postingDate->format('Y-m');

        $period = AccountingPeriod::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('period_year_month', $yearMonth)
            ->first();

        if (! $period instanceof AccountingPeriod || $period->status === 'OPEN') {
            return ['ok' => true];
        }

        if ($period->status === 'REOPENED_48H') {
            if ($period->reopen_window_ends_at !== null && $period->reopen_window_ends_at->isFuture()) {
                return ['ok' => true];
            }

            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'block' => new StructuredBlockPayload(
                    ruleCode: PeriodLockErrorCode::REOPEN_WINDOW_EXPIRED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'accounting.error.reopen_window_expired',
                    userMessage: "The 48-hour reopen window for period {$yearMonth} has expired. Request a new reopen authorization from the Tenant Admin.",
                    nextStepActor: 'TENANT_ADMIN',
                    auditMetadata: [
                        'branch_id' => $branchId,
                        'period_year_month' => $yearMonth,
                        'reopen_window_ends_at' => $period->reopen_window_ends_at?->toIso8601String(),
                    ],
                ),
            ];
        }

        return [
            'ok' => false,
            'status' => Response::HTTP_FORBIDDEN,
            'block' => new StructuredBlockPayload(
                ruleCode: RuleCode::PERIOD_LOCKED,
                responseCategory: RuleCode::PERIOD_LOCKED->category(),
                i18nKey: 'accounting.error.period_locked',
                userMessage: "Accounting period {$yearMonth} is locked ({$period->status}). Backdated postings are prohibited without an approved reopen window.",
                nextStepActor: 'TENANT_ADMIN',
                auditMetadata: [
                    'branch_id' => $branchId,
                    'period_year_month' => $yearMonth,
                    'period_status' => $period->status,
                ],
            ),
        ];
    }
}
