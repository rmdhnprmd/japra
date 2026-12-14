<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves branch/RBAC authorization and tenant-scoped SalesInvoice lookup
 * before any record enumeration can occur.
 */
final class SalesInvoiceAccessResolver
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar', 'finance.view'];

    private const ESCALATE_PERMISSIONS = ['sales.create_invoice', 'sales.verify_ar', 'approvals.approve_level1'];

    private const AR_REF_PERMISSIONS = ['sales.verify_ar', 'approvals.approve_level1', 'finance.view'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly BranchRoleDirectoryService $roleDirectory,
    ) {}

    /** @return list<string> */
    public function permissionsFor(string $scope, Tenant $tenant, User $actor): array
    {
        return match ($scope) {
            'view' => self::VIEW_PERMISSIONS,
            'ar_ref' => self::AR_REF_PERMISSIONS,
            'escalate' => self::ESCALATE_PERMISSIONS,
            'verify_ar' => $this->mutationPermissions($tenant, $actor, verifyAr: true),
            default => $this->mutationPermissions($tenant, $actor),
        };
    }

    /** @return list<string> */
    public function mutationPermissions(Tenant $tenant, User $actor, bool $verifyAr = false): array
    {
        $required = [$verifyAr ? 'sales.verify_ar' : 'sales.create_invoice'];
        $actor->loadMissing('roles');
        $isBranchManager = ! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER');
        $needsAccountantFallback = $actor->branch_id !== null
            && ! $this->roleDirectory->hasActiveAccountant($tenant->id, $actor->branch_id);

        if ($isBranchManager && ($verifyAr || $needsAccountantFallback)) {
            $required[] = 'approvals.approve_level1';
        }

        return $required;
    }

    /**
     * @param  list<string>  $permissions
     * @return array{ok: true, branch: ?Branch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeBranch(
        Tenant $tenant,
        User $actor,
        array $permissions,
        ?string $branchId,
        bool $isMutation,
        bool $requireBranch,
    ): array {
        return $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $permissions,
            requestedBranchId: $branchId,
            isMutation: $isMutation,
            requireBranch: $requireBranch,
        );
    }

    /**
     * @param  list<string>  $with
     * @return array{ok: true, invoice: SalesInvoice, branch: ?Branch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string, target_id?: string}
     */
    public function findAndAuthorize(
        Request $request,
        Tenant $tenant,
        User $actor,
        string $invoiceId,
        string $scope,
        bool $isMutation,
        array $with = [],
    ): array {
        $permissions = $this->permissionsFor($scope, $tenant, $actor);
        $requestedBranchId = $this->extractRequestedBranchId($request, $isMutation);
        $auth = $this->authorizeBranch($tenant, $actor, $permissions, $requestedBranchId, $isMutation, false);
        if (! $auth['ok']) {
            return $auth;
        }

        $branch = $auth['branch'];
        $invoice = SalesInvoice::query()
            ->when($with !== [], static fn ($query) => $query->with($with))
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->find($invoiceId);

        if (! $invoice instanceof SalesInvoice) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'INVOICE_NOT_FOUND',
                'message' => 'Sales Invoice not found.',
            ];
        }

        if ($isMutation && ! $branch instanceof Branch) {
            $branchAuth = $this->authorizeBranch($tenant, $actor, $permissions, $invoice->branch_id, true, true);
            if (! $branchAuth['ok']) {
                return [...$branchAuth, 'target_id' => $invoice->id];
            }

            $branch = $branchAuth['branch'];
        }

        return ['ok' => true, 'invoice' => $invoice, 'branch' => $branch];
    }

    private function extractRequestedBranchId(Request $request, bool $isMutation): ?string
    {
        $rawBranchId = $request->query('branch_id');
        if (is_string($rawBranchId) && trim($rawBranchId) !== '') {
            return trim($rawBranchId);
        }

        if ($isMutation) {
            $bodyBranchId = $request->input('branch_id');
            if (is_string($bodyBranchId) && trim($bodyBranchId) !== '') {
                return trim($bodyBranchId);
            }
        }

        return null;
    }
}
