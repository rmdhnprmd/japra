<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pos;

use App\Actions\Pos\ManagePosPaymentChannelAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\PosPaymentChannel;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages POS Payment Channels (Cash, QRIS, EDC Debit/Credit, Transfer) and COA mappings.
 */
final class PosPaymentChannelController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManagePosPaymentChannelAction $channelAction,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.view_reports', 'pos.manage_shifts', 'pos.operate_register', 'finance.view', 'finance.reconcile_bank'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_payment_channel');
        }

        $activeOnly = filter_var($request->query('active_only', false), FILTER_VALIDATE_BOOLEAN);
        $payload = $this->channelAction->listWithCoas($tenant, $auth['branch'], $activeOnly);

        return response()->json([
            'data' => $payload['channels'],
            'meta' => ['coas' => $payload['coas']],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->input('branch_id') ? (string) $request->input('branch_id') : null;
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.manage_shifts', 'finance.reconcile_bank', 'finance.journal_create'],
            requestedBranchId: $requestedBranchId,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_payment_channel');
        }

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'code' => ['required', 'string', 'max:40'],
            'name' => ['required', 'string', 'max:120'],
            'payment_method' => ['required', 'string', 'in:CASH,QRIS,DEBIT_CARD,CREDIT_CARD,CARD,TRANSFER,EWALLET'],
            'card_type' => ['nullable', 'string', 'in:CASH,QRIS,DEBIT,CREDIT,TRANSFER,EWALLET'],
            'clearing_coa_id' => ['required', 'uuid'],
            'settlement_coa_id' => ['nullable', 'uuid'],
            'mdr_expense_coa_id' => ['nullable', 'uuid'],
            'mdr_rate_pct' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'requires_edc_details' => ['nullable', 'boolean'],
            'bank_name' => ['nullable', 'string', 'max:80'],
            'terminal_tid' => ['nullable', 'string', 'max:60'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
        ]);

        if ($auth['branch'] !== null && empty($validated['branch_id']) && ! $actor->isTenantAdmin()) {
            $validated['branch_id'] = $auth['branch']->id;
        }

        $result = $this->channelAction->create($tenant, $actor, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_payment_channel');
        }

        return response()->json(['data' => $result['channel']], Response::HTTP_CREATED);
    }

    public function update(Request $request, string $channelId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($channelId)) {
            return response()->json(['error' => 'INVALID_CHANNEL_ID', 'message' => 'Invalid payment channel ID.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $channel = PosPaymentChannel::query()->where('tenant_id', $tenant->id)->find($channelId);
        if (! $channel instanceof PosPaymentChannel) {
            return response()->json(['error' => 'CHANNEL_NOT_FOUND', 'message' => 'Payment channel not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.manage_shifts', 'finance.reconcile_bank', 'finance.journal_create'],
            requestedBranchId: $channel->branch_id,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_payment_channel', $channel->id);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'payment_method' => ['sometimes', 'string', 'in:CASH,QRIS,DEBIT_CARD,CREDIT_CARD,CARD,TRANSFER,EWALLET'],
            'card_type' => ['nullable', 'string', 'in:CASH,QRIS,DEBIT,CREDIT,TRANSFER,EWALLET'],
            'clearing_coa_id' => ['sometimes', 'uuid'],
            'settlement_coa_id' => ['nullable', 'uuid'],
            'mdr_expense_coa_id' => ['nullable', 'uuid'],
            'mdr_rate_pct' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'requires_edc_details' => ['sometimes', 'boolean'],
            'bank_name' => ['nullable', 'string', 'max:80'],
            'terminal_tid' => ['nullable', 'string', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:9999'],
        ]);

        $result = $this->channelAction->update($tenant, $actor, $channel, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_payment_channel', $channel->id);
        }

        return response()->json(['data' => $result['channel']]);
    }
}
