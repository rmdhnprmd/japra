<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\CreateSalesInvoiceAction;
use App\Actions\Sales\VerifyArAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\StoreSalesInvoiceRequest;
use App\Http\Requests\Sales\VerifyArRequest;
use App\Models\Branch;
use App\Models\SalesInvoice;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SalesInvoiceController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly CreateSalesInvoiceAction $createInvoice,
        private readonly VerifyArAction $verifyArAction,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_invoice', 'sales.verify_ar', 'finance.view'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_invoice');
        }

        $branch = $auth['branch'];
        $invoices = SalesInvoice::query()
            ->with(['branch:id,code,name', 'customer:id,code,name', 'salesOrder:id,so_number,approved_by', 'creator:id,full_name', 'verifier:id,full_name', 'lines'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $invoices->map(static function (SalesInvoice $inv): array {
                $open = max(0.0, round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 4));

                return [
                    'id' => $inv->id,
                    'branch_id' => $inv->branch_id,
                    'branch_name' => $inv->branch?->name,
                    'sales_order_id' => $inv->sales_order_id,
                    'so_number' => $inv->salesOrder?->so_number,
                    'customer_id' => $inv->customer_id,
                    'customer_name' => $inv->customer?->name,
                    'invoice_number' => $inv->invoice_number,
                    'tax_invoice_no' => $inv->tax_invoice_no,
                    'status' => $inv->status,
                    'total_amount' => (float) $inv->total_amount,
                    'paid_amount' => (float) $inv->paid_amount,
                    'credited_amount' => (float) $inv->credited_amount,
                    'remaining_balance' => $open,
                    'due_date' => $inv->due_date?->toDateString(),
                    'ar_payment_reference' => $inv->ar_payment_reference,
                    'ar_verified_by_name' => $inv->verifier?->full_name,
                    'ar_verified_at' => $inv->ar_verified_at?->toIso8601String(),
                    'created_by' => $inv->created_by,
                    'created_by_name' => $inv->creator?->full_name,
                    'created_at' => $inv->created_at?->toIso8601String(),
                    'lines' => $inv->lines->map(static fn ($l): array => [
                        'id' => $l->id,
                        'description' => $l->description,
                        'qty' => (float) $l->qty,
                        'unit_price' => (float) $l->unit_price,
                        'tax_rate' => (float) $l->tax_rate,
                        'line_total' => (float) $l->line_total,
                    ])->values()->all(),
                ];
            })->values()->all(),
        ]);
    }

    public function store(StoreSalesInvoiceRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $required = ['sales.create_invoice'];

        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && $actor->branch_id !== null && ! $this->roleDirectory->hasActiveAccountant($tenant->id, $actor->branch_id)) {
            $required[] = 'approvals.approve_level1';
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $required,
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_invoice');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->createInvoice->execute(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $data,
            idempotencyKey: $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null,
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_invoice');
        }

        return response()->json(['data' => $result['invoice']], Response::HTTP_CREATED);
    }

    public function verifyAr(VerifyArRequest $request, string $invoiceId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $invoice = SalesInvoice::query()->where('tenant_id', $tenant->id)->find($invoiceId);
        if (! $invoice instanceof SalesInvoice) {
            return response()->json(['error' => 'INVOICE_NOT_FOUND', 'message' => 'Sales Invoice not found.'], Response::HTTP_NOT_FOUND);
        }

        $required = ['sales.verify_ar'];
        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER')) {
            $required[] = 'approvals.approve_level1';
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $required,
            requestedBranchId: $invoice->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_invoice', $invoice->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->verifyArAction->verify($tenant, $branch, $actor, $invoice, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_invoice', $invoice->id);
        }

        return response()->json([
            'data' => $result['invoice'],
            'owner_approved' => $result['owner_approved'],
        ]);
    }

    public function requestArVerification(Request $request, string $invoiceId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $invoice = SalesInvoice::query()->where('tenant_id', $tenant->id)->find($invoiceId);
        if (! $invoice instanceof SalesInvoice) {
            return response()->json(['error' => 'INVOICE_NOT_FOUND', 'message' => 'Sales Invoice not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_invoice', 'sales.verify_ar', 'approvals.approve_level1'],
            requestedBranchId: $invoice->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_invoice', $invoice->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->verifyArAction->requestEscalatedVerification($tenant, $branch, $actor, $invoice, $request->all(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_invoice', $invoice->id);
        }

        return response()->json([
            'approval_item_id' => $result['approval_item']->id,
            'status' => 'ESCALATED',
        ]);
    }
}
