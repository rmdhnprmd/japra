<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\GoodsReceivedNote;
use App\Models\PurchaseOrder;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use Symfony\Component\HttpFoundation\Response;

final class PurchasingScopedDocumentLookup
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
    ) {}

    /**
     * Authorize actor permissions and branch scope before fetching a single PurchaseOrder.
     *
     * @param  list<string>  $requiredPermissions
     * @param  list<string>  $with
     * @return array{ok: true, po: PurchaseOrder, branch: ?Branch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeAndFindPurchaseOrder(
        Tenant $tenant,
        User $actor,
        string $poId,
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
        $po = PurchaseOrder::query()
            ->when($with !== [], static fn ($q) => $q->with($with))
            ->where('tenant_id', $tenant->id)
            ->when($scopedBranchId !== null, static fn ($q) => $q->where('branch_id', $scopedBranchId))
            ->find($poId);

        if (! $po instanceof PurchaseOrder) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'PO_NOT_FOUND', 'message' => 'Purchase Order not found.'];
        }

        $branchResult = $requireBranch
            ? $this->ensureBranchAuthorized($tenant, $actor, $requiredPermissions, $po->branch_id, $isMutation, $auth['branch'])
            : ['ok' => true, 'branch' => $auth['branch']];

        return $branchResult['ok'] ? ['ok' => true, 'po' => $po, 'branch' => $branchResult['branch']] : $branchResult;
    }

    /**
     * Authorize actor permissions and branch scope before fetching a single GoodsReceivedNote.
     *
     * @param  list<string>  $requiredPermissions
     * @param  list<string>  $with
     * @return array{ok: true, grn: GoodsReceivedNote, branch: ?Branch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeAndFindGrn(
        Tenant $tenant,
        User $actor,
        string $grnId,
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
        $grn = GoodsReceivedNote::query()
            ->when($with !== [], static fn ($q) => $q->with($with))
            ->where('tenant_id', $tenant->id)
            ->when($scopedBranchId !== null, static fn ($q) => $q->where('branch_id', $scopedBranchId))
            ->find($grnId);

        if (! $grn instanceof GoodsReceivedNote) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'GRN_NOT_FOUND', 'message' => 'Goods Received Note not found.'];
        }

        $branchResult = $requireBranch
            ? $this->ensureBranchAuthorized($tenant, $actor, $requiredPermissions, $grn->branch_id, $isMutation, $auth['branch'])
            : ['ok' => true, 'branch' => $auth['branch']];

        return $branchResult['ok'] ? ['ok' => true, 'grn' => $grn, 'branch' => $branchResult['branch']] : $branchResult;
    }

    /**
     * Authorize actor permissions and branch scope before fetching a single SupplierBill for read.
     *
     * @param  list<string>  $requiredPermissions
     * @param  list<string>  $with
     * @return array{ok: true, bill: SupplierBill, branch: ?Branch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeAndFindBill(
        Tenant $tenant,
        User $actor,
        string $billId,
        array $requiredPermissions,
        array $with = [],
    ): array {
        $auth = $this->accessGuard->authorize($tenant, $actor, $requiredPermissions, null, false, false);
        if (! $auth['ok']) {
            return $auth;
        }

        $branch = $auth['branch'];
        $bill = SupplierBill::query()
            ->when($with !== [], static fn ($q) => $q->with($with))
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->find($billId);

        if (! $bill instanceof SupplierBill) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'BILL_NOT_FOUND', 'message' => 'Supplier bill not found.'];
        }

        return ['ok' => true, 'bill' => $bill, 'branch' => $branch];
    }

    /**
     * Authorize dynamic PO-linked vs standalone permissions and branch scope before mutating a SupplierBill.
     *
     * @param  ?array<string, mixed>  $validatedData
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeAndFindMutableBill(
        Tenant $tenant,
        User $actor,
        string $billId,
        ?array $validatedData = null,
    ): array {
        $explicitPoLinked = $validatedData !== null
            && array_key_exists('purchase_order_id', $validatedData)
            && ! empty($validatedData['purchase_order_id']);
        $preFetchPermissions = $explicitPoLinked
            ? ['purchasing.create_po']
            : ['purchasing.create_po', 'finance.journal_create'];

        $auth = $this->accessGuard->authorize($tenant, $actor, $preFetchPermissions, null, true, false);
        if (! $auth['ok']) {
            return $auth;
        }

        $scopedBranchId = $this->resolveScopedBranchId($tenant, $actor, $auth['branch'], true);
        $bill = SupplierBill::query()
            ->where('tenant_id', $tenant->id)
            ->when($scopedBranchId !== null, static fn ($q) => $q->where('branch_id', $scopedBranchId))
            ->find($billId);

        if (! $bill instanceof SupplierBill) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'BILL_NOT_FOUND', 'message' => 'Supplier bill not found.'];
        }

        $resultingPoId = $validatedData !== null && array_key_exists('purchase_order_id', $validatedData)
            ? $validatedData['purchase_order_id']
            : $bill->purchase_order_id;
        $requiredPerms = empty($resultingPoId) ? ['purchasing.create_po', 'finance.journal_create'] : ['purchasing.create_po'];

        if ($requiredPerms !== $preFetchPermissions || ! $auth['branch'] instanceof Branch) {
            $postAuth = $this->accessGuard->authorize($tenant, $actor, $requiredPerms, $bill->branch_id, true, true);
            if (! $postAuth['ok']) {
                return $postAuth;
            }
        }

        return ['ok' => true, 'bill' => $bill];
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
