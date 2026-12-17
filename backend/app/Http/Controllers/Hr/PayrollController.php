<?php

declare(strict_types=1);

namespace App\Http\Controllers\Hr;

use App\Actions\Hr\ConfirmBankPayrollTransferAction;
use App\Actions\Hr\CreatePayrollRunAction;
use App\Actions\Hr\DisbursePayrollBatchAction;
use App\Actions\Hr\RetryFailedPayoutsAction;
use App\Actions\Hr\SubmitPayrollBatchAction;
use App\Actions\Hr\VerifyPayrollBatchAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Hr\ConfirmBankPayrollTransferRequest;
use App\Http\Requests\Hr\CreatePayrollRunRequest;
use App\Http\Requests\Hr\DisbursePayrollRequest;
use App\Http\Requests\Hr\DistributePayslipsRequest;
use App\Http\Requests\Hr\ExportBankPayrollRequest;
use App\Http\Requests\Hr\RetryFailedPayoutsRequest;
use App\Http\Resources\Hr\PayrollBatchResource;
use App\Jobs\Hr\DistributePayslipsJob;
use App\Models\Branch;
use App\Models\PayrollBatch;
use App\Models\PayrollBatchItem;
use App\Models\PayslipDistribution;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Hr\BankPayrollExportService;
use App\Services\Hr\HrAccessService;
use App\Services\Hr\PayslipPdfService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\CsvExportFormatter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\Response;

/**
 * Multi-Sub-Batch Payroll Run, Submit, Accountant Verify, Disburse, and Retry Failed Payouts Controller
 * (PRD 05 §6.7, PRD 17 §4.3, PRD 18 §6, PRD 23 §3.3).
 */
class PayrollController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $guard,
        private readonly HrAccessService $hrAccess,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly CreatePayrollRunAction $createRunAction,
        private readonly SubmitPayrollBatchAction $submitAction,
        private readonly VerifyPayrollBatchAction $verifyAction,
        private readonly DisbursePayrollBatchAction $disburseAction,
        private readonly RetryFailedPayoutsAction $retryAction,
        private readonly ConfirmBankPayrollTransferAction $confirmBankAction,
        private readonly BankPayrollExportService $bankExportService,
        private readonly CsvExportFormatter $csvFormatter,
        private readonly PayslipPdfService $payslipPdf,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id') ? (string) $request->query('branch_id') : null;

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.payroll_draft', 'hr.payroll_verify', 'hr.payroll_disburse', 'hr.manage_staff'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'payroll_batch');
        }

        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $this->approvalWorkflow->activeDeputyFor($actor) : null;
        $isPureBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('HR_PAYROLL') && ! $actor->hasRole('ACCOUNTANT');
        $effectiveBranchId = $auth['branch']?->id ?? $actor->branch_id;
        $branchHasHrOrAccountant = $effectiveBranchId !== null
            ? $this->roleDirectory->hasActiveHrOrAccountant($tenant->id, $effectiveBranchId)
            : true;

        if ($isPureBm && $branchHasHrOrAccountant && ($deputy === null || ! $deputy->grant_payroll_final)) {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Branch Managers cannot access Payroll when active HR or Accountant roles exist in the branch.',
                    ['actor_id' => $actor->id, 'branch_id' => $effectiveBranchId],
                ),
            ], $request, $actor, 'payroll_batch');
        }

        if ($deputy !== null && ! $deputy->grant_payroll_final && ! $actor->hasRole('HR_PAYROLL') && ! $actor->hasRole('ACCOUNTANT')) {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Payroll access is locked for ungranted Deputy Approvers.',
                    ['actor_id' => $actor->id],
                ),
            ], $request, $actor, 'payroll_batch');
        }

        $query = PayrollBatch::query()
            ->where('tenant_id', $tenant->id)
            ->with(['branch:id,name,code', 'creator:id,full_name', 'verifier:id,full_name', 'approver:id,full_name', 'disburser:id,full_name', 'items.employee:id,employee_code,full_name,user_id,bank_code,bank_account_number', 'payoutBatch.items', 'payslipDistributions'])
            ->withCount('items');

        if ($auth['branch'] !== null) {
            $query->where('branch_id', $auth['branch']->id);
        }

        if (! $isTa) {
            $query->where('batch_scope', 'REGULAR_STAFF');
        } elseif ($request->filled('batch_scope')) {
            $query->where('batch_scope', strtoupper((string) $request->query('batch_scope')));
        }

        if ($request->filled('period_year_month')) {
            $query->where('period_year_month', (string) $request->query('period_year_month'));
        }
        if ($request->filled('status')) {
            $query->where('status', strtoupper((string) $request->query('status')));
        }

        $batches = $query->orderByDesc('created_at')->get();

        return response()->json([
            'data' => $batches->map(function (PayrollBatch $batch) use ($request, $actor, $isTa): array {
                $actorInBatch = ! $isTa && $batch->items->contains(
                    static fn ($item): bool => $item->employee?->user_id === $actor->id,
                );

                return (new PayrollBatchResource($batch, redactAmounts: $actorInBatch, includeItems: true))->resolve($request);
            })->values()->all(),
            'meta' => [
                'branch_has_hr_or_accountant' => $branchHasHrOrAccountant,
                'bm_fallback_active' => $isPureBm && ! $branchHasHrOrAccountant,
                'can_draft' => $isTa || $actor->hasRole('HR_PAYROLL') || $actor->hasRole('ACCOUNTANT') || ($isPureBm && ! $branchHasHrOrAccountant),
                'can_verify' => $actor->hasRole('ACCOUNTANT'),
                'can_disburse' => $isTa || $actor->hasRole('ACCOUNTANT') || ($deputy !== null && $deputy->grant_payroll_final),
            ],
        ]);
    }

    #[RequiresPrimaryRead]
    public function show(Request $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.payroll_draft', 'hr.payroll_verify', 'hr.payroll_disburse', 'hr.manage_staff'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'payroll_batch', $batchId);
        }

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()
            ->where('tenant_id', $tenant->id)
            ->with(['branch:id,name,code', 'creator:id,full_name', 'verifier:id,full_name', 'approver:id,full_name', 'disburser:id,full_name', 'items.employee:id,employee_code,full_name,user_id,bank_code,bank_account_number', 'payoutBatch.items', 'payslipDistributions'])
            ->withCount('items')
            ->find($batchId);

        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        $isTa = $actor->isTenantAdmin();
        if (! $isTa && $batch->branch_id !== null && $auth['branch'] !== null && $batch->branch_id !== $auth['branch']->id) {
            return response()->json(['error' => 'BRANCH_CONTEXT_MISMATCH', 'message' => 'Cannot view payroll batch outside your active branch.'], Response::HTTP_FORBIDDEN);
        }

        if (! $isTa && $batch->batch_scope !== 'REGULAR_STAFF') {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Only Tenant Admins can inspect Executive Officer or Owner Payroll sub-batches.',
                    ['batch_id' => $batch->id, 'scope' => $batch->batch_scope],
                ),
            ], $request, $actor, 'payroll_batch', $batch->id);
        }

        $actorInBatch = ! $isTa && $batch->items->contains(
            static fn ($item): bool => $item->employee?->user_id === $actor->id,
        );
        if ($actorInBatch) {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'You are strictly blocked from viewing payroll details that contain your own compensation.',
                    ['batch_id' => $batch->id, 'actor_id' => $actor->id],
                ),
            ], $request, $actor, 'payroll_batch', $batch->id);
        }

        return response()->json([
            'data' => (new PayrollBatchResource($batch, redactAmounts: false, includeItems: true))->resolve($request),
        ]);
    }

    public function store(CreatePayrollRunRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');
        $validated = $request->validated();
        $requestedBranchId = isset($validated['branch_id'])
            ? (string) $validated['branch_id']
            : ($request->header('X-Branch-Id') ? (string) $request->header('X-Branch-Id') : null);

        if ($actor->isTenantAdmin()) {
            $branch = $this->resolveAdminBranch($tenant, $actor, $requestedBranchId);
            if (! $branch instanceof Branch) {
                return response()->json(['error' => 'BRANCH_REQUIRED', 'message' => 'No active branch found for payroll run.'], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        } else {
            $auth = $this->guard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['hr.payroll_draft', 'hr.manage_staff'],
                requestedBranchId: $requestedBranchId,
                isMutation: true,
                requireBranch: true,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'payroll_batch');
            }
            $branch = $auth['branch'];
        }

        $result = $this->createRunAction->execute(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $validated,
            idempotencyKey: $request->header('Idempotency-Key') ?: null,
            ipAddress: $request->ip(),
        );
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'payroll_run');
        }

        $isTa = $actor->isTenantAdmin();

        return response()->json([
            'run_group_id' => $result['run_group_id'],
            'data' => collect($result['batches'])->map(
                static fn (PayrollBatch $b): array => (new PayrollBatchResource(
                    resource: $b,
                    redactAmounts: ! $isTa && $b->batch_scope !== 'REGULAR_STAFF',
                    includeItems: $isTa || $b->batch_scope === 'REGULAR_STAFF',
                ))->resolve($request),
            )->values()->all(),
        ], Response::HTTP_CREATED);
    }

    public function submit(Request $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        $requestedBranchId = $request->input('branch_id')
            ? (string) $request->input('branch_id')
            : ($batch->branch_id ?: ($request->header('X-Branch-Id') ? (string) $request->header('X-Branch-Id') : null));

        if ($actor->isTenantAdmin()) {
            $branch = $this->resolveAdminBranch($tenant, $actor, $requestedBranchId);
            if (! $branch instanceof Branch) {
                return response()->json(['error' => 'BRANCH_REQUIRED', 'message' => 'No active branch found for payroll submission.'], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        } else {
            $auth = $this->guard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['hr.payroll_draft', 'hr.manage_staff'],
                requestedBranchId: $requestedBranchId,
                isMutation: true,
                requireBranch: true,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'payroll_batch', $batchId);
            }
            $branch = $auth['branch'];
        }

        $result = $this->submitAction->execute($tenant, $branch, $actor, $batch, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'payroll_batch', $batch->id);
        }

        $isTa = $actor->isTenantAdmin();

        return response()->json([
            'data' => (new PayrollBatchResource(
                resource: $result['batch'],
                redactAmounts: ! $isTa && $result['batch']->batch_scope !== 'REGULAR_STAFF',
                includeItems: true,
            ))->resolve($request),
            'sod_routing' => $result['sod_routing'],
        ]);
    }

    public function verify(Request $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.payroll_verify'],
            requestedBranchId: $request->input('branch_id') ? (string) $request->input('branch_id') : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'payroll_batch', $batchId);
        }

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        $result = $this->verifyAction->execute($tenant, $auth['branch'], $actor, $batch, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'payroll_batch', $batch->id);
        }

        return response()->json([
            'data' => (new PayrollBatchResource($result['batch'], redactAmounts: false, includeItems: true))->resolve($request),
            'approval_item_id' => $result['approval_item']->id,
        ]);
    }

    public function disburse(DisbursePayrollRequest $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        if (! $actor->isTenantAdmin() && $this->approvalWorkflow->activeDeputyFor($actor) === null) {
            $auth = $this->guard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['hr.payroll_disburse', 'hr.payroll_verify'],
                requestedBranchId: null,
                isMutation: true,
                requireBranch: false,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'payroll_batch', $batchId);
            }
        }

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        $result = $this->disburseAction->execute(
            tenant: $tenant,
            actor: $actor,
            batch: $batch,
            data: $request->validated(),
            idempotencyKey: $request->header('Idempotency-Key') ?: null,
            ipAddress: $request->ip(),
        );
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'payroll_batch', $batch->id);
        }

        return response()->json([
            'data' => (new PayrollBatchResource($result['batch'], redactAmounts: false, includeItems: true))->resolve($request),
        ]);
    }

    public function retryFailedPayouts(RetryFailedPayoutsRequest $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        if (! $actor->isTenantAdmin() && $this->approvalWorkflow->activeDeputyFor($actor) === null) {
            $auth = $this->guard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['hr.payroll_disburse', 'hr.payroll_verify'],
                requestedBranchId: null,
                isMutation: true,
                requireBranch: false,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'payroll_batch', $batchId);
            }
        }

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        $result = $this->retryAction->execute($tenant, $actor, $batch, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'payroll_batch', $batch->id);
        }

        return response()->json([
            'data' => (new PayrollBatchResource($result['batch'], redactAmounts: false, includeItems: true))->resolve($request),
            'retried_count' => $result['retried_count'],
        ]);
    }

    #[RequiresPrimaryRead]
    public function exportBankFile(ExportBankPayrollRequest $request, string $batchId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        if (! $actor->isTenantAdmin() && $this->approvalWorkflow->activeDeputyFor($actor) === null) {
            $auth = $this->guard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['hr.payroll_disburse', 'hr.payroll_verify', 'hr.export'],
                requestedBranchId: null,
                isMutation: false,
                requireBranch: false,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'payroll_batch', $batchId);
            }
        }

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        if (! $actor->isTenantAdmin() && $batch->batch_scope !== 'REGULAR_STAFF') {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Only Tenant Admins can export Executive Officer or Owner Payroll bank transfer files.',
                    ['batch_id' => $batch->id, 'scope' => $batch->batch_scope],
                ),
            ], $request, $actor, 'payroll_batch', $batch->id);
        }

        try {
            $exported = $this->bankExportService->exportBatch(
                tenant: $tenant,
                actor: $actor,
                batch: $batch,
                format: (string) $request->validated('format'),
                ipAddress: $request->ip(),
            );
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'error' => 'PAYROLL_BANK_EXPORT_ERROR',
                'message' => $e->getMessage(),
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        return $this->csvFormatter->csvResponse($exported['content'], $exported['filename']);
    }

    public function confirmBankTransfer(ConfirmBankPayrollTransferRequest $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        if (! $actor->isTenantAdmin() && $this->approvalWorkflow->activeDeputyFor($actor) === null) {
            $auth = $this->guard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['hr.payroll_disburse', 'hr.payroll_verify'],
                requestedBranchId: null,
                isMutation: true,
                requireBranch: false,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'payroll_batch', $batchId);
            }
        }

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        $result = $this->confirmBankAction->execute($tenant, $actor, $batch, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'payroll_batch', $batch->id);
        }

        return response()->json([
            'data' => (new PayrollBatchResource($result['batch'], redactAmounts: false, includeItems: true))->resolve($request),
        ]);
    }

    #[RequiresPrimaryRead]
    public function downloadPayslip(Request $request, string $batchId, string $itemId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.view', 'hr.payroll_draft', 'hr.payroll_verify', 'hr.payroll_disburse', 'hr.manage_staff', 'hr.export'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'payroll_batch_item', $itemId);
        }

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        /** @var PayrollBatchItem|null $item */
        $item = PayrollBatchItem::query()
            ->where('tenant_id', $tenant->id)
            ->where('payroll_batch_id', $batch->id)
            ->with('employee')
            ->find($itemId);
        if (! $item instanceof PayrollBatchItem) {
            return response()->json(['error' => 'PAYROLL_ITEM_NOT_FOUND', 'message' => 'Payroll item was not found.'], Response::HTTP_NOT_FOUND);
        }

        $isTa = $actor->isTenantAdmin();
        $isSelf = $item->employee?->user_id !== null && $item->employee->user_id === $actor->id;

        if (! $isTa) {
            if ($batch->branch_id !== null && $actor->branch_id !== null && $batch->branch_id !== $actor->branch_id && ! $isSelf) {
                return response()->json(['error' => 'BRANCH_CONTEXT_MISMATCH', 'message' => 'Cannot download payslip outside your active branch.'], Response::HTTP_FORBIDDEN);
            }

            if ($batch->batch_scope !== 'REGULAR_STAFF' && ! $isSelf) {
                return $this->respondFailure([
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->hrAccess->payrollSelfActionBlocked(
                        'Only Tenant Admins or the recipient can download Executive or Owner payslips.',
                        ['batch_id' => $batch->id, 'scope' => $batch->batch_scope],
                    ),
                ], $request, $actor, 'payroll_batch_item', $item->id);
            }

            if (! $isSelf) {
                $mgmtAuth = $this->guard->authorize(
                    tenant: $tenant,
                    actor: $actor,
                    requiredPermissions: ['hr.payroll_draft', 'hr.payroll_verify', 'hr.payroll_disburse', 'hr.manage_staff', 'hr.export'],
                    requestedBranchId: null,
                    isMutation: false,
                    requireBranch: false,
                );
                if (! $mgmtAuth['ok']) {
                    return response()->json(['error' => 'PAYSLIP_FORBIDDEN', 'message' => 'You can only download your own payslip.'], Response::HTTP_FORBIDDEN);
                }
            }

            if ($isSelf && ! in_array($batch->status, ['DISBURSED', 'PARTIALLY_FAILED_DISBURSEMENT'], true)) {
                return $this->respondFailure([
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->hrAccess->payrollSelfActionBlocked(
                        'Own payslip download is blocked before the payroll batch is disbursed.',
                        ['batch_id' => $batch->id, 'status' => $batch->status],
                    ),
                ], $request, $actor, 'payroll_batch_item', $item->id);
            }
        }

        $passwordModeOverride = $request->query('password_mode')
            ? strtoupper((string) $request->query('password_mode'))
            : null;
        if ($passwordModeOverride !== null && ! in_array($passwordModeOverride, ['NONE', 'BIRTH_DATE', 'NIK'], true)) {
            $passwordModeOverride = null;
        }

        $rendered = $this->payslipPdf->generate(
            tenant: $tenant,
            batch: $batch,
            item: $item,
            actor: $actor,
            passwordModeOverride: $passwordModeOverride,
            ipAddress: $request->ip(),
            purpose: 'PAYSLIP_AUTHENTICATED_DOWNLOAD',
        );

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $batch->branch_id,
            actorId: $actor->id,
            eventType: 'PAYSLIP_PDF_DOWNLOADED',
            targetType: 'payroll_batch_item',
            targetId: $item->id,
            auditMetadata: [
                'payroll_batch_id' => $batch->id,
                'employee_id' => $item->employee_id,
                'password_protected' => $rendered['password_protected'],
                'password_mode' => $rendered['password_mode'],
            ],
            ipAddress: $request->ip(),
        );

        return response($rendered['pdf_bytes'], Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$rendered['filename'].'"',
            'X-Payslip-Password-Protected' => $rendered['password_protected'] ? 'true' : 'false',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
        ]);
    }

    public function distributePayslips(DistributePayslipsRequest $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.payroll_disburse', 'hr.payroll_draft', 'hr.payroll_verify', 'hr.manage_staff'],
            requestedBranchId: null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'payroll_batch', $batchId);
        }

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        $isTa = $actor->isTenantAdmin();
        if (! $isTa && $batch->branch_id !== null && $actor->branch_id !== $batch->branch_id) {
            return response()->json(['error' => 'BRANCH_CONTEXT_MISMATCH', 'message' => 'Cannot distribute payslips outside your active branch.'], Response::HTTP_FORBIDDEN);
        }

        if (! $isTa && $batch->batch_scope !== 'REGULAR_STAFF') {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Only Tenant Admins can distribute Executive or Owner payslips.',
                    ['batch_id' => $batch->id, 'scope' => $batch->batch_scope],
                ),
            ], $request, $actor, 'payroll_batch', $batch->id);
        }

        if (in_array($batch->status, ['REJECTED', 'REJECTED_BY_AUDITOR'], true)) {
            return response()->json([
                'error' => 'PAYSLIP_DISTRIBUTION_BLOCKED',
                'message' => 'Payslips cannot be distributed for rejected payroll batches.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $validated = $request->validated();
        DistributePayslipsJob::dispatch(
            tenantId: $tenant->id,
            batchId: $batch->id,
            actorId: $actor->id,
            channels: array_values(array_map('strval', (array) $validated['channels'])),
            itemIds: isset($validated['item_ids']) ? array_values(array_map('strval', (array) $validated['item_ids'])) : null,
            forceResend: (bool) ($validated['force_resend'] ?? false),
            passwordModeOverride: isset($validated['password_mode']) ? (string) $validated['password_mode'] : null,
        );

        $distributions = PayslipDistribution::query()
            ->where('tenant_id', $tenant->id)
            ->where('payroll_batch_id', $batch->id)
            ->orderBy('created_at')
            ->get();

        return response()->json([
            'status' => 'dispatched',
            'data' => $this->serializeDistributions($distributions),
            'summary' => [
                'total' => $distributions->count(),
                'sent' => $distributions->where('status', 'SENT')->count(),
                'failed' => $distributions->where('status', 'FAILED')->count(),
                'pending' => $distributions->where('status', 'PENDING')->count(),
            ],
        ]);
    }

    #[RequiresPrimaryRead]
    public function listPayslipDistributions(Request $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.payroll_draft', 'hr.payroll_verify', 'hr.payroll_disburse', 'hr.manage_staff', 'hr.view'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'payroll_batch', $batchId);
        }

        /** @var PayrollBatch|null $batch */
        $batch = PayrollBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PayrollBatch) {
            return response()->json(['error' => 'PAYROLL_BATCH_NOT_FOUND', 'message' => 'Payroll batch was not found.'], Response::HTTP_NOT_FOUND);
        }

        if (! $actor->isTenantAdmin() && $batch->batch_scope !== 'REGULAR_STAFF') {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Only Tenant Admins can inspect Executive or Owner payslip distribution logs.',
                    ['batch_id' => $batch->id],
                ),
            ], $request, $actor, 'payroll_batch', $batch->id);
        }

        $distributions = PayslipDistribution::query()
            ->where('tenant_id', $tenant->id)
            ->where('payroll_batch_id', $batch->id)
            ->orderBy('created_at')
            ->get();

        return response()->json([
            'data' => $this->serializeDistributions($distributions),
            'summary' => [
                'total' => $distributions->count(),
                'sent' => $distributions->where('status', 'SENT')->count(),
                'failed' => $distributions->where('status', 'FAILED')->count(),
                'pending' => $distributions->where('status', 'PENDING')->count(),
            ],
        ]);
    }

    /**
     * @param  Collection<int, PayslipDistribution>  $distributions
     * @return list<array<string, mixed>>
     */
    private function serializeDistributions(Collection $distributions): array
    {
        return $distributions->map(static fn (PayslipDistribution $pd): array => [
            'id' => $pd->id,
            'payroll_batch_item_id' => $pd->payroll_batch_item_id,
            'employee_id' => $pd->employee_id,
            'channel' => $pd->channel,
            'recipient_masked' => $pd->recipient_masked,
            'status' => $pd->status,
            'attempt_count' => (int) $pd->attempt_count,
            'password_mode' => $pd->password_mode,
            'failure_reason' => $pd->failure_reason,
            'sent_at' => $pd->sent_at?->toIso8601String(),
            'last_attempt_at' => $pd->last_attempt_at?->toIso8601String(),
        ])->values()->all();
    }

    private function resolveAdminBranch(Tenant $tenant, User $actor, ?string $requestedBranchId): ?Branch
    {
        if ($requestedBranchId !== null && $requestedBranchId !== '' && strtoupper($requestedBranchId) !== 'ALL') {
            return Branch::query()->where('tenant_id', $tenant->id)->find($requestedBranchId);
        }

        $fallbackBranchId = $actor->acting_as_bm_branch_id ?: $actor->branch_id;
        if ($fallbackBranchId !== null) {
            return Branch::query()->where('tenant_id', $tenant->id)->find($fallbackBranchId);
        }

        return Branch::query()->where('tenant_id', $tenant->id)->orderBy('created_at')->orderBy('id')->first();
    }
}
