<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pos;

use App\Actions\Pos\ManagePosSettlementAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\PosSettlementBatch;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages daily non-cash POS Settlement Reconciliation batches (EDC Debit/Credit, QRIS, Transfer)
 * and posts balanced Bank + MDR GL entries under anti-self-approval SoD.
 */
final class PosSettlementController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManagePosSettlementAction $settlementAction,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.view_reports', 'pos.manage_shifts', 'finance.view', 'finance.reconcile_bank'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_settlement_batch');
        }

        $payload = $this->settlementAction->listBatchesAndUnsettled($tenant, $auth['branch']);

        return response()->json([
            'data' => $payload['batches'],
            'meta' => ['unsettled_summary' => $payload['unsettled_summary']],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.manage_shifts', 'finance.reconcile_bank', 'finance.journal_create'],
            requestedBranchId: $request->input('branch_id') ? (string) $request->input('branch_id') : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'pos_settlement_batch');
        }

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'pos_payment_channel_id' => ['required', 'uuid'],
            'period_from' => ['required', 'date'],
            'period_to' => ['required', 'date'],
            'settlement_date' => ['nullable', 'date'],
            'settlement_coa_id' => ['nullable', 'uuid'],
            'settled_bank_amount' => ['required', 'numeric', 'min:0'],
            'actual_mdr_amount' => ['nullable', 'numeric', 'min:0'],
            'bank_reference' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $result = $this->settlementAction->createBatch($tenant, $auth['branch'], $actor, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_settlement_batch');
        }

        return response()->json(['data' => $result['batch']], Response::HTTP_CREATED);
    }

    public function post(Request $request, string $batchId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($batchId)) {
            return response()->json(['error' => 'INVALID_BATCH_ID', 'message' => 'Invalid settlement batch ID.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $batch = PosSettlementBatch::query()->where('tenant_id', $tenant->id)->find($batchId);
        if (! $batch instanceof PosSettlementBatch) {
            return response()->json(['error' => 'SETTLEMENT_BATCH_NOT_FOUND', 'message' => 'Settlement batch not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.manage_shifts', 'finance.reconcile_bank', 'finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: $batch->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'pos_settlement_batch', $batch->id);
        }

        $result = $this->settlementAction->postBatch($tenant, $auth['branch'], $actor, $batch, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_settlement_batch', $batch->id);
        }

        return response()->json(['data' => $result['batch']]);
    }
}
