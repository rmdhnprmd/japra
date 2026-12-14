<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ResolveShortageClaimAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\ShortageClaimCashSettlementRequest;
use App\Http\Requests\Finance\ShortageClaimPayrollDeductionRequest;
use App\Http\Resources\Finance\ApBillResource;
use App\Http\Resources\Finance\ShortageClaimResource;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\EmployeeShortageClaim;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\FinanceDocumentTraceService;
use App\Services\Finance\FinanceExportCsvGenerator;
use App\Services\Finance\FinanceStageResponsibilityResolver;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class ShortageClaimController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ResolveShortageClaimAction $resolveClaim,
        private readonly FinanceDocumentTraceService $traceService,
        private readonly FinanceStageResponsibilityResolver $stageResolver,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly FinanceExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.pay_disbursement', 'hr.payroll_verify'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee_shortage_claim');
        }

        $branch = $auth['branch'];
        $claims = EmployeeShortageClaim::query()
            ->with(['branch:id,code,name', 'employeeUser:id,full_name,email,staff_id', 'resolver:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $claims->map(static fn (EmployeeShortageClaim $c): array => ShortageClaimResource::format($c))->values()->all(),
        ]);
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.export', 'finance.pay_disbursement', 'hr.payroll_verify'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee_shortage_claim');
        }

        $branch = $auth['branch'];
        $statusFilter = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;

        $claims = EmployeeShortageClaim::query()
            ->with(['branch:id,code,name', 'employeeUser:id,full_name,email,staff_id', 'resolver:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when(
                $statusFilter !== null && $statusFilter !== '' && $statusFilter !== 'ALL',
                static fn ($q) => $q->where('status', $statusFilter),
            )
            ->orderByDesc('created_at')
            ->limit(500)
            ->get();

        $formatted = $claims->map(static fn (EmployeeShortageClaim $c): array => ShortageClaimResource::format($c))->values()->all();
        $csv = $this->csvGenerator->generateShortageClaims($formatted);
        $filename = $this->csvGenerator->buildFilename('shortage-claims', $branch);

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function show(Request $request, string $claimId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $claim = EmployeeShortageClaim::query()
            ->with([
                'branch:id,code,name',
                'employeeUser:id,full_name,email,staff_id',
                'resolver:id,full_name',
                'cashBankAccount:id,name',
                'settlementJournalEntry:id,journal_number,posting_date',
            ])
            ->where('tenant_id', $tenant->id)
            ->find($claimId);

        if (! $claim instanceof EmployeeShortageClaim) {
            return response()->json(['error' => 'CLAIM_NOT_FOUND', 'message' => 'Shortage claim not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.pay_disbursement', 'hr.payroll_verify', 'hr.payroll_draft', 'approvals.approve_level1'],
            requestedBranchId: $claim->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$claim->id]);
        $writeOffApproval = $activeApprovals['SHORTAGE_CLAIM_WRITE_OFF:'.$claim->id] ?? null;
        $trace = $this->traceService->forShortageClaim($claim, $actor, $writeOffApproval);
        $auditTimeline = $this->auditTimelineLoader->loadForSubject($tenant->id, ['SHORTAGE_CLAIM_WRITE_OFF'], $claim->id);

        $accounts = CashBankAccount::query()
            ->with('account:id,code,name')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $claim->branch_id)
            ->where('is_active', true)
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => ShortageClaimResource::formatDetail($claim, $writeOffApproval, $trace, $auditTimeline),
            'cash_bank_accounts' => $accounts->map(static fn (CashBankAccount $a): array => ApBillResource::formatCashBankSummary($a))->values()->all(),
        ]);
    }

    public function cashSettlement(ShortageClaimCashSettlementRequest $request, string $claimId): JsonResponse
    {
        $ctx = $this->resolveClaimAndAuthorize($request, $claimId, ['finance.reconcile_bank', 'finance.journal_create', 'approvals.approve_level1']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $data = $request->validated();
        $file = $request->file('receipt_file');
        if ($file instanceof UploadedFile) {
            $originalName = $file->getClientOriginalName() ?: 'settlement-receipt.pdf';
            $safeName = preg_replace('/[^A-Za-z0-9._-]/', '-', $originalName) ?: 'settlement-receipt.pdf';
            $dir = "tenants/{$ctx['tenant']->id}/finance/shortage-claims/{$ctx['claim']->id}";
            $storedPath = Storage::disk('local')->putFileAs($dir, $file, Uuid::v7()->toRfc4122().'-'.$safeName);
            if (is_string($storedPath) && $storedPath !== '') {
                $data['receipt_attachment_key'] = $storedPath;
            }
        }

        $result = $this->resolveClaim->cashSettlement($ctx['tenant'], $ctx['branch'], $ctx['actor'], $ctx['claim'], $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $ctx['actor'], 'employee_shortage_claim', $ctx['claim']->id);
        }

        return response()->json(['data' => $result['claim']]);
    }

    public function payrollDeduction(ShortageClaimPayrollDeductionRequest $request, string $claimId): JsonResponse
    {
        $ctx = $this->resolveClaimAndAuthorize($request, $claimId, ['hr.payroll_draft', 'hr.payroll_verify', 'finance.journal_create']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->resolveClaim->payrollDeduction($ctx['tenant'], $ctx['branch'], $ctx['actor'], $ctx['claim'], $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $ctx['actor'], 'employee_shortage_claim', $ctx['claim']->id);
        }

        return response()->json([
            'data' => $result['claim'],
            'deducted_this_cycle' => $result['deducted_this_cycle'],
            'carry_forward_balance' => $result['carry_forward_balance'],
        ]);
    }

    public function requestWriteOff(Request $request, string $claimId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $claim = EmployeeShortageClaim::query()->where('tenant_id', $tenant->id)->find($claimId);
        if (! $claim instanceof EmployeeShortageClaim) {
            return response()->json(['error' => 'CLAIM_NOT_FOUND', 'message' => 'Shortage claim not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:500']]);
        $auth = $this->accessGuard->authorize($tenant, $actor, ['finance.journal_create', 'hr.payroll_draft', 'approvals.approve_level1'], $claim->branch_id, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->resolveClaim->requestWriteOff($tenant, $branch, $actor, $claim, $validated['reason'], $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        return response()->json(['approval_item_id' => $result['approval_item']->id, 'status' => 'ESCALATED']);
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{actor: User, tenant: Tenant, branch: Branch, claim: EmployeeShortageClaim}
     */
    private function resolveClaimAndAuthorize(Request $request, string $claimId, array $permissions): JsonResponse|array
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $claim = EmployeeShortageClaim::query()->where('tenant_id', $tenant->id)->find($claimId);
        if (! $claim instanceof EmployeeShortageClaim) {
            return response()->json(['error' => 'CLAIM_NOT_FOUND', 'message' => 'Shortage claim not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, $permissions, $claim->branch_id, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];

        return ['actor' => $actor, 'tenant' => $tenant, 'branch' => $branch, 'claim' => $claim];
    }
}
