<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Str;

/**
 * Builds base tenant, tab, branch, search, and date-range query scopes for the Approval Inbox.
 */
final class ApprovalInboxScopeBuilder
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
    ) {}

    public function canViewBranchApprovals(User $actor, bool $isTa, ?DeputyAssignment $deputy): bool
    {
        return $isTa
            || $deputy !== null
            || $actor->hasRole('BRANCH_MANAGER')
            || $this->accessGuard->hasAnyPermission($actor, ['approvals.view', 'approvals.approve_level1']);
    }

    /**
     * @return Builder<ApprovalItem>
     */
    public function baseQuery(string $tenantId): Builder
    {
        return ApprovalItem::query()->where('tenant_id', $tenantId);
    }

    /**
     * @param  Builder<ApprovalItem>  $query
     */
    public function applyTabScope(
        Builder $query,
        string $tab,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        string $requestedBranchId,
    ): string {
        switch ($tab) {
            case 'needs_my_decision':
                // PRD 16 §4.1: ignores sidebar branch filter so no escalated item is ever missed!
                if (! $isTa && $deputy === null) {
                    $query->whereRaw('1 = 0');
                } else {
                    $query->where('tier_level', 2)
                        ->whereIn('status', ['PENDING', 'ESCALATED'])
                        ->where('is_payroll_final', false);

                    if ($deputy !== null) {
                        $query->where('maker_user_id', '!=', $actor->id);
                        if ($actor->branch_id !== null) {
                            $query->where('branch_id', '!=', $actor->branch_id);
                        }
                    }
                }

                return 'needs_my_decision';

            case 'payroll_final':
                if ($isTa) {
                    $query->where('is_payroll_final', true)
                        ->whereIn('status', ['PENDING', 'ESCALATED']);
                } elseif ($deputy !== null && $deputy->grant_payroll_final) {
                    // Deputy can ONLY see REGULAR staff payroll (strictly excluding EXECUTIVE & OWNER & self)
                    $query->where('is_payroll_final', true)
                        ->whereIn('status', ['PENDING', 'ESCALATED'])
                        ->where('payroll_sub_batch', 'REGULAR')
                        ->where('maker_user_id', '!=', $actor->id);
                } else {
                    $query->whereRaw('1 = 0');
                }

                return 'payroll_final';

            case 'pending':
                if (! $this->canViewBranchApprovals($actor, $isTa, $deputy)) {
                    $query->whereRaw('1 = 0');
                } else {
                    $query->where('tier_level', 1)->where('status', 'PENDING');
                    $this->applyBranchScope($query, $actor, $isTa, $requestedBranchId);
                }

                return 'pending';

            case 'escalated':
                if (! $this->canViewBranchApprovals($actor, $isTa, $deputy)) {
                    $query->whereRaw('1 = 0');
                } else {
                    $query->where('tier_level', 2)->whereIn('status', ['PENDING', 'ESCALATED']);
                    $this->applyBranchScope($query, $actor, $isTa, $requestedBranchId);
                }

                return 'escalated';

            case 'history':
                $this->applyHistoryScope($query, $actor, $isTa, $deputy, $requestedBranchId);

                return 'history';

            case 'my_submissions':
            default:
                $query->where('maker_user_id', $actor->id)
                    ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES']);

                return 'my_submissions';
        }
    }

    /**
     * @param  Builder<ApprovalItem>  $query
     */
    public function applySearch(Builder $query, string $search): void
    {
        $trimmed = trim($search);
        if ($trimmed === '') {
            return;
        }

        $operator = $query->getConnection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';
        $pattern = '%'.addcslashes($trimmed, '%_\\').'%';

        $query->where(function (Builder $q) use ($operator, $pattern): void {
            $q->where('subject_reference', $operator, $pattern)
                ->orWhere('subject_type', $operator, $pattern)
                ->orWhere('subject_summary', $operator, $pattern)
                ->orWhere('rule_code', $operator, $pattern)
                ->orWhere('status', $operator, $pattern)
                ->orWhereHas('maker', fn (Builder $makerQuery) => $makerQuery->where('full_name', $operator, $pattern))
                ->orWhereHas('branch', function (Builder $branchQuery) use ($operator, $pattern): void {
                    $branchQuery->where('code', $operator, $pattern)
                        ->orWhere('name', $operator, $pattern);
                });
        });
    }

    /**
     * Applies optional YYYY-MM-DD inclusive date range filtering in tenant timezone.
     *
     * @param  Builder<ApprovalItem>  $query
     */
    public function applyDateRange(
        Builder $query,
        string $normalizedTab,
        Tenant $tenant,
        string $dateFrom,
        string $dateTo,
    ): void {
        $timezone = $tenant->timezone ?: 'Asia/Jakarta';
        $from = $this->parseLocalDate($dateFrom, $timezone);
        $to = $this->parseLocalDate($dateTo, $timezone);

        if ($from === null && $to === null) {
            return;
        }

        $columnExpr = $normalizedTab === 'history'
            ? 'COALESCE(decided_at, updated_at)'
            : 'COALESCE(first_submitted_at, created_at)';

        if ($from !== null) {
            $query->whereRaw("{$columnExpr} >= ?", [$from->startOfDay()->utc()]);
        }

        if ($to !== null) {
            $query->whereRaw("{$columnExpr} <= ?", [$to->endOfDay()->utc()]);
        }
    }

    /**
     * @param  Builder<ApprovalItem>  $query
     */
    private function applyHistoryScope(
        Builder $query,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        string $requestedBranchId,
    ): void {
        $query->whereIn('status', ['APPROVED', 'REJECTED', 'REQUEST_CHANGES', 'CANCELLED']);
        if ($isTa && $requestedBranchId !== '' && Str::isUuid($requestedBranchId)) {
            $query->where('branch_id', $requestedBranchId);
        } elseif (! $isTa && $deputy !== null) {
            $query->where(function (Builder $q) use ($actor, $deputy): void {
                $q->where('is_payroll_final', false)
                    ->orWhere('maker_user_id', $actor->id);
                if ($deputy->grant_payroll_final) {
                    $q->orWhere(function (Builder $payrollQ): void {
                        $payrollQ->where('is_payroll_final', true)
                            ->where('payroll_sub_batch', 'REGULAR');
                    });
                }
            });
        } elseif (! $isTa && $deputy === null) {
            if ($this->canViewBranchApprovals($actor, $isTa, $deputy)) {
                if ($actor->branch_id !== null) {
                    $query->where('branch_id', $actor->branch_id);
                }
                $query->where(function (Builder $q) use ($actor): void {
                    $q->where('is_payroll_final', false)
                        ->orWhere('maker_user_id', $actor->id);
                });
            } else {
                // Makers without approver permissions only see their own historical submissions
                $query->where('maker_user_id', $actor->id);
            }
        }
    }

    /**
     * @param  Builder<ApprovalItem>  $query
     */
    private function applyBranchScope(Builder $query, User $actor, bool $isTa, string $requestedBranchId): void
    {
        if ($isTa && $requestedBranchId !== '' && Str::isUuid($requestedBranchId)) {
            $query->where('branch_id', $requestedBranchId);
        } elseif (! $isTa && $actor->branch_id !== null) {
            $query->where('branch_id', $actor->branch_id);
        }
    }

    private function parseLocalDate(string $raw, string $timezone): ?CarbonImmutable
    {
        $trimmed = trim($raw);
        if ($trimmed === '' || preg_match('/^\d{4}-\d{2}-\d{2}$/', $trimmed) !== 1) {
            return null;
        }

        try {
            $parsed = CarbonImmutable::createFromFormat('!Y-m-d', $trimmed, $timezone);
        } catch (\Throwable) {
            return null;
        }

        return $parsed->format('Y-m-d') === $trimmed ? $parsed : null;
    }
}
