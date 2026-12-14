<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageCoaAndOpeningBalanceAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\StoreCoaAccountRequest;
use App\Http\Requests\Finance\StoreOpeningBalanceRequest;
use App\Http\Resources\Finance\CoaResource;
use App\Models\Branch;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Finance\FinanceExportCsvGenerator;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class CoaController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly ManageCoaAndOpeningBalanceAction $manageCoa,
        private readonly TenantContext $tenantContext,
        private readonly FinanceExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            $tenant,
            $actor,
            ['finance.view', 'finance.journal_create'],
            $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            false,
            false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'chart_of_account');
        }

        if ($this->tenantContext->connectionName() !== 'pgsql_read' && ! $this->tenantContext->isSupportSession()) {
            $this->coaCatalog->ensureAllSystemAccounts($tenant->id);
        }

        return response()->json(CoaResource::indexPayload(
            tenantId: $tenant->id,
            branch: $auth['branch'],
            activeOnly: $request->boolean('active_only'),
            status: $request->query('status') ? (string) $request->query('status') : null,
        ));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            $tenant,
            $actor,
            ['finance.view', 'finance.export', 'finance.journal_create'],
            $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            false,
            false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'chart_of_account');
        }

        if ($this->tenantContext->connectionName() !== 'pgsql_read' && ! $this->tenantContext->isSupportSession()) {
            $this->coaCatalog->ensureAllSystemAccounts($tenant->id);
        }

        $payload = CoaResource::indexPayload(
            tenantId: $tenant->id,
            branch: $auth['branch'],
            activeOnly: $request->boolean('active_only'),
            status: $request->query('status') ? (string) $request->query('status') : null,
        );
        $accounts = is_array($payload['data'] ?? null) ? $payload['data'] : [];

        $accountTypeFilter = $request->query('account_type')
            ? strtoupper(trim((string) $request->query('account_type')))
            : null;
        if ($accountTypeFilter !== null && $accountTypeFilter !== '') {
            $accounts = array_values(array_filter(
                $accounts,
                static fn (array $acc): bool => strtoupper((string) ($acc['account_type'] ?? '')) === $accountTypeFilter,
            ));
        }

        $csv = $this->csvGenerator->generateCoaDirectory($accounts);
        $filename = $this->csvGenerator->buildFilename('chart-of-accounts', $auth['branch']);

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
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

        return response()->json([
            'data' => CoaResource::formatAccount($result['account'], false),
        ], Response::HTTP_CREATED);
    }

    public function openingBalancesIndex(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            $tenant,
            $actor,
            ['finance.view', 'finance.journal_create'],
            $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            false,
            false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'opening_balance');
        }

        return response()->json(CoaResource::openingBalancesPayload($tenant->id, $auth['branch']));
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
