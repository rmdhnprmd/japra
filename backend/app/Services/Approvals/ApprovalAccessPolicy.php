<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Encapsulates actor role/deputy context, branch-scope guards, item visibility,
 * and submission branch resolution for the Approval Inbox API (R-03).
 */
final class ApprovalAccessPolicy
{
    public function __construct(
        private readonly ApprovalWorkflowService $workflow,
        private readonly ApprovalInboxQuery $inboxQuery,
    ) {}

    /**
     * @return array{is_ta: bool, deputy: ?DeputyAssignment, is_bm: bool, default_tab: string}
     */
    public function resolveActorContext(User $actor): array
    {
        $actor->loadMissing('roles');

        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $this->workflow->activeDeputyFor($actor) : null;
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');

        $defaultTab = ($isTa || $deputy !== null)
            ? 'needs_my_decision'
            : ($isBm ? 'pending' : 'my_submissions');

        return [
            'is_ta' => $isTa,
            'deputy' => $deputy,
            'is_bm' => $isBm,
            'default_tab' => $defaultTab,
        ];
    }

    /**
     * Parses and normalizes Approval Inbox list query parameters.
     *
     * @return array{
     *   tab: string,
     *   branch_id: string,
     *   filter: string,
     *   search: string,
     *   sort: string,
     *   dir: string,
     *   date_from: string,
     *   date_to: string
     * }
     */
    public function parseIndexParams(Request $request, string $defaultTab): array
    {
        $rawBranchId = trim((string) $request->query('branch_id', ''));

        return [
            'tab' => strtolower(trim((string) $request->query('tab', $defaultTab))),
            'branch_id' => ($rawBranchId !== '' && Str::isUuid($rawBranchId)) ? $rawBranchId : '',
            'filter' => strtoupper(trim((string) $request->query('filter', 'ALL'))),
            'search' => trim((string) $request->query('search', '')),
            'sort' => strtolower(trim((string) $request->query('sort', ''))),
            'dir' => strtolower(trim((string) $request->query('dir', ''))),
            'date_from' => trim((string) $request->query('date_from', '')),
            'date_to' => trim((string) $request->query('date_to', '')),
        ];
    }

    public function isBranchScopeMismatch(
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
        string $requestedBranchId,
    ): bool {
        return ! $isTa
            && $deputy === null
            && $requestedBranchId !== ''
            && $actor->branch_id !== null
            && $requestedBranchId !== $actor->branch_id;
    }

    public function canViewApprovalItem(
        ApprovalItem $item,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
    ): bool {
        if ($isTa || $item->maker_user_id === $actor->id) {
            return true;
        }

        if ($item->is_payroll_final) {
            return $deputy !== null
                && $deputy->grant_payroll_final
                && $item->payroll_sub_batch === 'REGULAR';
        }

        if ($deputy !== null) {
            return true;
        }

        if (! $this->inboxQuery->canViewBranchApprovals($actor, $isTa, $deputy)) {
            return false;
        }

        return $actor->branch_id === null || $item->branch_id === $actor->branch_id;
    }

    public function findVisibleItem(
        Tenant $tenant,
        User $actor,
        string $approvalId,
        bool $isTa,
        ?DeputyAssignment $deputy,
    ): ?ApprovalItem {
        if (! Str::isUuid($approvalId)) {
            return null;
        }

        $item = ApprovalItem::query()
            ->with(['branch:id,name,code,timezone', 'maker:id,full_name,email,avatar_data_url', 'decider:id,full_name,email'])
            ->where('tenant_id', $tenant->id)
            ->find($approvalId);

        if (! $item instanceof ApprovalItem || ! $this->canViewApprovalItem($item, $actor, $isTa, $deputy)) {
            return null;
        }

        return $item;
    }

    /**
     * Resolves the target branch for an approval submission, falling back to the
     * tenant's first active branch when neither request nor actor specifies one.
     *
     * @param  array<string, mixed>  $validated
     */
    public function resolveSubmissionBranch(Tenant $tenant, User $actor, array $validated): ?Branch
    {
        $branchId = ! empty($validated['branch_id'])
            ? (string) $validated['branch_id']
            : (string) ($actor->branch_id ?? '');

        if ($branchId === '') {
            return Branch::query()
                ->where('tenant_id', $tenant->id)
                ->where('status', 'ACTIVE')
                ->orderBy('created_at')
                ->first();
        }

        /** @var Branch $branch */
        $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($branchId);

        return $branch;
    }
}
