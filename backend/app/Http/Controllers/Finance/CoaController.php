<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageCoaAndOpeningBalanceAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\StoreCoaAccountRequest;
use App\Http\Requests\Finance\StoreOpeningBalanceRequest;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class CoaController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly ManageCoaAndOpeningBalanceAction $manageCoa,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.journal_create'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'chart_of_account');
        }

        $this->coaCatalog->ensureAllSystemAccounts($tenant->id);
        $branch = $auth['branch'];

        $accounts = ChartOfAccount::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static function ($q) use ($branch): void {
                $q->where(static function ($sub) use ($branch): void {
                    $sub->whereNull('branch_id')->orWhere('branch_id', $branch->id);
                });
            })
            ->orderBy('code')
            ->get();

        return response()->json([
            'data' => $accounts->map(static fn (ChartOfAccount $a): array => [
                'id' => $a->id,
                'branch_id' => $a->branch_id,
                'code' => $a->code,
                'name' => $a->name,
                'account_type' => $a->account_type,
                'is_interbranch_clearing' => (bool) $a->is_interbranch_clearing,
                'is_system_account' => (bool) $a->is_system_account,
            ])->values()->all(),
        ]);
    }

    public function store(StoreCoaAccountRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.journal_create', 'finance.period_lock'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: ! empty($data['branch_id']),
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'chart_of_account');
        }

        $branch = ! empty($data['branch_id']) ? $auth['branch'] : null;
        $result = $this->manageCoa->createAccount($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'chart_of_account');
        }

        return response()->json(['data' => $result['account']], Response::HTTP_CREATED);
    }

    public function openingBalancesIndex(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.journal_create'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'opening_balance');
        }

        $branch = $auth['branch'];
        $submissions = ApprovalItem::query()
            ->with(['branch:id,code,name', 'maker:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->where('subject_type', 'OPENING_BALANCE')
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        return response()->json([
            'data' => $submissions->map(static fn (ApprovalItem $item): array => [
                'id' => $item->id,
                'branch_id' => $item->branch_id,
                'branch_name' => $item->branch?->name,
                'subject_reference' => $item->subject_reference,
                'subject_summary' => $item->subject_summary,
                'amount' => (float) $item->amount,
                'status' => $item->status,
                'maker_name' => $item->maker?->full_name,
                'action_payload' => $item->action_payload,
                'created_at' => $item->created_at?->toIso8601String(),
            ])->values()->all(),
        ]);
    }

    public function submitOpeningBalance(StoreOpeningBalanceRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'opening_balance');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageCoa->submitOpeningBalance($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'opening_balance');
        }

        return response()->json([
            'approval_item_id' => $result['approval_item']->id,
            'status' => $result['approval_item']->status,
            'total_amount' => $result['total_amount'],
            'lines' => $result['lines'],
        ], Response::HTTP_CREATED);
    }
}
