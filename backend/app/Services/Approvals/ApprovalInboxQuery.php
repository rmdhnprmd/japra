<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

/**
 * Unifies Approval Inbox tab scoping and badge counting so list queries and counters
 * never drift out of sync (PRD 03 §6.3 & PRD 16 §4.1).
 */
final class ApprovalInboxQuery
{
    /**
     * @return array{tab: string, items: Collection<int, ApprovalItem>}
     */
    public function fetchTabItems(
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        string $tab,
        string $requestedBranchId = '',
        int $limit = 100,
    ): array {
        $query = $this->baseQuery($tenant->id)
            ->with(['branch:id,name,code,timezone', 'maker:id,full_name,email', 'decider:id,full_name,email']);

        $normalizedTab = $this->applyTabScope($query, $tab, $actor, $isTa, $deputy, $requestedBranchId);

        $items = $query
            ->orderBy('sla_due_at', 'asc')
            ->orderByDesc('created_at')
            ->limit($limit)
            ->get();

        return ['tab' => $normalizedTab, 'items' => $items];
    }

    /**
     * @return array{needs_my_decision: int, payroll_final: int, pending: int, escalated: int, my_submissions: int}
     */
    public function tabCounts(
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        bool $isBm,
        string $requestedBranchId = '',
    ): array {
        $needsDecision = ($isTa || $deputy !== null)
            ? $this->countForTab('needs_my_decision', $tenant->id, $actor, $isTa, $deputy, $requestedBranchId)
            : 0;

        $payrollFinal = ($isTa || ($deputy !== null && $deputy->grant_payroll_final))
            ? $this->countForTab('payroll_final', $tenant->id, $actor, $isTa, $deputy, $requestedBranchId)
            : 0;

        $pending = ($isTa || $isBm)
            ? $this->countForTab('pending', $tenant->id, $actor, $isTa, $deputy, $requestedBranchId)
            : 0;

        $escalated = ($isTa || $isBm)
            ? $this->countForTab('escalated', $tenant->id, $actor, $isTa, $deputy, $requestedBranchId)
            : 0;

        $mySubmissions = $this->countForTab('my_submissions', $tenant->id, $actor, $isTa, $deputy, $requestedBranchId);

        return [
            'needs_my_decision' => $needsDecision,
            'payroll_final' => $payrollFinal,
            'pending' => $pending,
            'escalated' => $escalated,
            'my_submissions' => $mySubmissions,
        ];
    }

    /**
     * @return Builder<ApprovalItem>
     */
    private function baseQuery(string $tenantId): Builder
    {
        return ApprovalItem::query()->where('tenant_id', $tenantId);
    }

    private function countForTab(
        string $tab,
        string $tenantId,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        string $requestedBranchId = '',
    ): int {
        $query = $this->baseQuery($tenantId);
        $this->applyTabScope($query, $tab, $actor, $isTa, $deputy, $requestedBranchId);

        return $query->count();
    }

    /**
     * @param  Builder<ApprovalItem>  $query
     */
    private function applyTabScope(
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
                $query->where('tier_level', 1)->where('status', 'PENDING');
                $this->applyBranchScope($query, $actor, $isTa, $requestedBranchId);

                return 'pending';

            case 'escalated':
                $query->where('tier_level', 2)->whereIn('status', ['PENDING', 'ESCALATED']);
                $this->applyBranchScope($query, $actor, $isTa, $requestedBranchId);

                return 'escalated';

            case 'history':
                $query->whereIn('status', ['APPROVED', 'REJECTED', 'REQUEST_CHANGES', 'CANCELLED']);
                if ($isTa && $requestedBranchId !== '') {
                    $query->where('branch_id', $requestedBranchId);
                } elseif (! $isTa && $deputy === null && $actor->branch_id !== null) {
                    $query->where('branch_id', $actor->branch_id);
                }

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
    private function applyBranchScope(Builder $query, User $actor, bool $isTa, string $requestedBranchId): void
    {
        if ($isTa && $requestedBranchId !== '') {
            $query->where('branch_id', $requestedBranchId);
        } elseif (! $isTa && $actor->branch_id !== null) {
            $query->where('branch_id', $actor->branch_id);
        }
    }
}

