<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\PurchaseRequisition;
use App\Models\PurchaseRfq;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use Symfony\Component\HttpFoundation\Response;

final class PurchasingRequisitionRfqLookup
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
    ) {}

    /**
     * @param  list<string>  $requiredPermissions
     * @param  list<string>  $with
     * @return array{ok: true, requisition: PurchaseRequisition, branch: ?Branch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeAndFindRequisition(
        Tenant $tenant,
        User $actor,
        string $prId,
        array $requiredPermissions,
        bool $isMutation,
        bool $requireBranch = false,
        array $with = [],
    ): array {
        $auth = $this->accessGuard->authorize($tenant, $actor, $requiredPermissions, null, $isMutation, false);
        if (! $auth['ok']) {
            return $auth;
        }

        $scopedBranchId = $this->resolveScopedBranchId($tenant, $actor, $auth['branch'], $isMutation);
        $pr = PurchaseRequisition::query()
            ->when($with !== [], static fn ($q) => $q->with($with))
            ->where('tenant_id', $tenant->id)
            ->when($scopedBranchId !== null, static fn ($q) => $q->where('branch_id', $scopedBranchId))
            ->find($prId);

        if (! $pr instanceof PurchaseRequisition) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'PR_NOT_FOUND',
                'message' => 'Purchase Requisition not found.',
            ];
        }

        $branchResult = $requireBranch
            ? $this->ensureBranchAuthorized($tenant, $actor, $requiredPermissions, $pr->branch_id, $isMutation, $auth['branch'])
            : ['ok' => true, 'branch' => $auth['branch']];

        return $branchResult['ok']
            ? ['ok' => true, 'requisition' => $pr, 'branch' => $branchResult['branch']]
            : $branchResult;
    }

    /**
     * @param  list<string>  $requiredPermissions
     * @param  list<string>  $with
     * @return array{ok: true, rfq: PurchaseRfq, branch: ?Branch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeAndFindRfq(
        Tenant $tenant,
        User $actor,
        string $rfqId,
        array $requiredPermissions,
        bool $isMutation,
        bool $requireBranch = false,
        array $with = [],
    ): array {
        $auth = $this->accessGuard->authorize($tenant, $actor, $requiredPermissions, null, $isMutation, false);
        if (! $auth['ok']) {
            return $auth;
        }

        $scopedBranchId = $this->resolveScopedBranchId($tenant, $actor, $auth['branch'], $isMutation);
        $rfq = PurchaseRfq::query()
            ->when($with !== [], static fn ($q) => $q->with($with))
            ->where('tenant_id', $tenant->id)
            ->when($scopedBranchId !== null, static fn ($q) => $q->where('branch_id', $scopedBranchId))
            ->find($rfqId);

        if (! $rfq instanceof PurchaseRfq) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'RFQ_NOT_FOUND',
                'message' => 'Request for Quotation not found.',
            ];
        }

        $branchResult = $requireBranch
            ? $this->ensureBranchAuthorized($tenant, $actor, $requiredPermissions, $rfq->branch_id, $isMutation, $auth['branch'])
            : ['ok' => true, 'branch' => $auth['branch']];

        return $branchResult['ok']
            ? ['ok' => true, 'rfq' => $rfq, 'branch' => $branchResult['branch']]
            : $branchResult;
    }

    private function resolveScopedBranchId(Tenant $tenant, User $actor, ?Branch $branch, bool $isMutation): ?string
    {
        if ($branch instanceof Branch) {
            return $branch->id;
        }

        return $isMutation && $actor->isTenantAdmin() && $tenant->status !== 'TRIAL'
            ? $actor->acting_as_bm_branch_id
            : null;
    }

    /**
     * @param  list<string>  $requiredPermissions
     * @return array{ok: true, branch: Branch}|array{ok: false, status: int, block?: StructuredBlockPayload}
     */
    private function ensureBranchAuthorized(
        Tenant $tenant,
        User $actor,
        array $requiredPermissions,
        string $documentBranchId,
        bool $isMutation,
        ?Branch $branch,
    ): array {
        if ($branch instanceof Branch) {
            return ['ok' => true, 'branch' => $branch];
        }

        $branchAuth = $this->accessGuard->authorize($tenant, $actor, $requiredPermissions, $documentBranchId, $isMutation, true);
        if (! $branchAuth['ok']) {
            return $branchAuth;
        }

        /** @var Branch $resolvedBranch */
        $resolvedBranch = $branchAuth['branch'];

        return ['ok' => true, 'branch' => $resolvedBranch];
    }
}
