<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\ManageCreditNoteAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\StoreCreditNoteRequest;
use App\Http\Requests\Sales\UpdateCreditNoteRequest;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\CreditNotePdfGenerator;
use App\Services\Sales\SalesDocumentListSupport;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class CreditNoteController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ManageCreditNoteAction $manageCn,
        private readonly CreditNotePdfGenerator $pdfGenerator,
        private readonly SalesDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly SalesDocumentListSupport $listSupport,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar', 'inventory.receive_stock'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note');
        }

        $branch = $auth['branch'];
        $params = $this->listSupport->extractListParams($request);

        $baseQuery = CreditNote::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($params['q'] !== '', function ($query) use ($params): void {
                $q = $params['q'];
                $like = '%'.$q.'%';
                $query->where(function ($sub) use ($like, $q): void {
                    $sub->where('cn_number', 'ilike', $like)
                        ->orWhere('reason', 'ilike', $like)
                        ->orWhereHas('salesInvoice', static fn ($iq) => $iq->where('invoice_number', 'ilike', $like)
                            ->orWhereHas('customer', static fn ($cq) => $cq->matchingSearch($q)));
                    $this->listSupport->orCommonRelationSearch($sub, $q, searchCustomer: false);
                });
            });

        $query = (clone $baseQuery)
            ->with($this->creditNoteRelations())
            ->when($params['status'] !== null, static fn ($query) => $query->where('status', $params['status']));

        $this->listSupport->applySort(
            query: $query,
            table: 'credit_notes',
            numberColumn: 'cn_number',
            sortKey: $params['sort_key'],
            sortDir: $params['sort_dir'],
            nullableDateColumns: ['return' => 'return_received_at'],
            customerSort: static function ($qBuilder, string $dir): void {
                $qBuilder->orderBy(
                    Customer::select('customers.name')
                        ->join('sales_invoices', 'sales_invoices.customer_id', '=', 'customers.id')
                        ->whereColumn('sales_invoices.id', 'credit_notes.sales_invoice_id')
                        ->limit(1),
                    $dir,
                );
            },
        );

        return $this->listSupport->respondList(
            request: $request,
            baseQuery: $baseQuery,
            query: $query,
            serializer: fn (CreditNote $cn): array => $this->serializeCreditNote($cn),
        );
    }

    public function show(Request $request, string $cnId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $cn = CreditNote::query()
            ->with($this->creditNoteRelations())
            ->where('tenant_id', $tenant->id)
            ->find($cnId);

        if (! $cn instanceof CreditNote) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar', 'inventory.receive_stock', 'finance.view'],
            requestedBranchId: $cn->branch_id,
            isMutation: false,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note', $cn->id);
        }

        $payload = $this->serializeCreditNote($cn);
        $payload['trace'] = $this->traceService->forCreditNote($cn, $actor);
        $payload['audit_timeline'] = $this->auditTimelineLoader->loadForSubject(
            $tenant->id,
            ['CREDIT_NOTE'],
            $cn->id,
        );

        return response()->json(['data' => $payload]);
    }

    /**
     * @return list<string>
     */
    private function creditNoteRelations(): array
    {
        return [
            'branch:id,code,name',
            'salesInvoice.customer',
            'creator:id,full_name,avatar_data_url',
            'approver:id,full_name',
            'returnReceiver:id,full_name',
            'poster:id,full_name',
            'lines.product:id,sku,name',
        ];
    }

    /** @return array<string, mixed> */
    private function serializeCreditNote(CreditNote $cn): array
    {
        return [
            'id' => $cn->id,
            'branch_id' => $cn->branch_id,
            'branch_code' => $cn->branch?->code,
            'branch_name' => $cn->branch?->name,
            'sales_invoice_id' => $cn->sales_invoice_id,
            'invoice_number' => $cn->salesInvoice?->invoice_number,
            'customer_id' => $cn->salesInvoice?->customer_id,
            ...SalesDocumentSupportService::serializeCustomerParty(
                $cn->salesInvoice?->customer,
                includeCode: true,
                includeContact: true,
            ),
            'cn_number' => $cn->cn_number,
            'status' => $cn->status,
            'total_amount' => (float) $cn->total_amount,
            'reason' => $cn->reason,
            'notes' => $cn->notes,
            ...SalesDocumentSupportService::serializeCreatorParty($cn->created_by, $cn->creator),
            'approved_by_name' => $cn->approver?->full_name,
            'return_received_by_name' => $cn->returnReceiver?->full_name,
            'return_received_at' => $cn->return_received_at?->toIso8601String(),
            'posted_by_name' => $cn->poster?->full_name,
            'posted_at' => $cn->posted_at?->toIso8601String(),
            'created_at' => $cn->created_at?->toIso8601String(),
            'lines' => $cn->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'return_condition' => $l->return_condition,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }

    public function downloadPdf(Request $request, string $cnId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $cn = CreditNote::query()->where('tenant_id', $tenant->id)->find($cnId);
        if (! $cn instanceof CreditNote) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar', 'inventory.receive_stock', 'finance.view'],
            requestedBranchId: $cn->branch_id,
            isMutation: false,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note', $cn->id);
        }

        $bytes = $this->pdfGenerator->generate($tenant, $cn);
        $safeNumber = preg_replace('/[^A-Za-z0-9._-]/', '-', $cn->cn_number) ?: 'credit-note';
        $filename = $safeNumber.'.pdf';

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function store(StoreCreditNoteRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageCn->create($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'credit_note');
        }

        return response()->json(['data' => $result['credit_note']], Response::HTTP_CREATED);
    }

    public function update(UpdateCreditNoteRequest $request, string $cnId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $cn = CreditNote::query()->where('tenant_id', $tenant->id)->find($cnId);
        if (! $cn instanceof CreditNote) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: $cn->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note', $cn->id);
        }

        $result = $this->manageCn->update($tenant, $actor, $cn, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'credit_note', $cn->id);
        }

        return response()->json(['data' => $this->serializeCreditNote($result['credit_note'])]);
    }

    public function submit(Request $request, string $cnId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $cn = CreditNote::query()->where('tenant_id', $tenant->id)->find($cnId);
        if (! $cn instanceof CreditNote) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: $cn->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note', $cn->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageCn->submit($tenant, $branch, $actor, $cn, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'credit_note', $cn->id);
        }

        return response()->json([
            'data' => $result['credit_note'],
            'approval_item_id' => $result['approval_item_id'],
        ]);
    }

    public function cancel(Request $request, string $cnId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $cn = CreditNote::query()->where('tenant_id', $tenant->id)->find($cnId);
        if (! $cn instanceof CreditNote) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: $cn->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note', $cn->id);
        }

        $result = $this->manageCn->cancel($tenant, $actor, $cn, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'credit_note', $cn->id);
        }

        return response()->json(['data' => $this->serializeCreditNote($result['credit_note'])]);
    }

    public function postReversal(Request $request, string $cnId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $cn = CreditNote::query()->where('tenant_id', $tenant->id)->find($cnId);
        if (! $cn instanceof CreditNote) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $required = ['sales.verify_ar', 'finance.journal_create'];
        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && ! $this->roleDirectory->hasActiveAccountant($tenant->id, $cn->branch_id)) {
            $required[] = 'approvals.approve_level1';
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $required,
            requestedBranchId: $cn->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note', $cn->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageCn->postReversal($tenant, $branch, $actor, $cn, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'credit_note', $cn->id);
        }

        return response()->json(['data' => $result['credit_note']]);
    }
}
