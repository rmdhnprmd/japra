<?php

declare(strict_types=1);

namespace App\Http\Controllers\Assets;

use App\Actions\Assets\RunAssetDepreciationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Assets\StoreDepreciationRunRequest;
use App\Models\AssetDepreciationRun;
use App\Models\Branch;
use App\Services\Assets\AssetAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AssetDepreciationController extends Controller
{
    public function __construct(
        private readonly AssetAccessService $access,
        private readonly RunAssetDepreciationAction $depreciationAction,
    ) {}

    public function preview(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $requestedBranchId = $this->access->resolveRequestedBranchId($request);
        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.view', 'assets.manage', 'assets.verify_depreciation'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_depreciation_run');
        }

        $validated = $request->validate([
            'period_year_month' => ['nullable', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'units_by_asset' => ['nullable', 'array'],
        ]);
        $period = (string) ($validated['period_year_month'] ?? now()->format('Y-m'));
        $unitsMap = [];
        if (is_array($validated['units_by_asset'] ?? null)) {
            foreach ($validated['units_by_asset'] as $k => $v) {
                if (is_string($k) && is_numeric($v)) {
                    $unitsMap[$k] = max(0.0, (float) $v);
                }
            }
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];

        return response()->json($this->depreciationAction->preview($tenant, $branch, $period, $unitsMap));
    }

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $requestedBranchId = $this->access->resolveRequestedBranchId($request);
        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.view', 'assets.manage', 'assets.verify_depreciation'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_depreciation_run');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;

        return response()->json([
            'runs' => $this->depreciationAction->listRuns($tenant, $branchScope),
        ]);
    }

    public function store(StoreDepreciationRunRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $data = $request->validated();
        $requestedBranchId = isset($data['branch_id']) && trim((string) $data['branch_id']) !== ''
            ? (string) $data['branch_id']
            : $this->access->resolveRequestedBranchId($request);

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.verify_depreciation', 'assets.manage'],
            requestedBranchId: $requestedBranchId,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_depreciation_run');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $idempotencyKey = $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null;
        $res = $this->depreciationAction->createRun($tenant, $branch, $actor, $data, $idempotencyKey, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_depreciation_run');
        }

        return response()->json(['run' => $res['run']], Response::HTTP_CREATED);
    }

    public function verify(Request $request, string $runId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $run = AssetDepreciationRun::query()->where('tenant_id', $tenant->id)->find($runId);
        if (! $run instanceof AssetDepreciationRun) {
            return response()->json(['error' => 'DEPRECIATION_RUN_NOT_FOUND', 'message' => 'Depreciation run not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.verify_depreciation', 'assets.manage'],
            requestedBranchId: $run->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_depreciation_run', $run->id);
        }

        $idempotencyKey = $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null;
        $res = $this->depreciationAction->verifyRun($tenant, $actor, $run, $idempotencyKey, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_depreciation_run', $run->id);
        }

        return response()->json(['run' => $res['run']]);
    }

    public function escalate(Request $request, string $runId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $run = AssetDepreciationRun::query()->where('tenant_id', $tenant->id)->find($runId);
        if (! $run instanceof AssetDepreciationRun) {
            return response()->json(['error' => 'DEPRECIATION_RUN_NOT_FOUND', 'message' => 'Depreciation run not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage', 'assets.verify_depreciation'],
            requestedBranchId: $run->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_depreciation_run', $run->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->depreciationAction->escalateRun($tenant, $branch, $actor, $run, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_depreciation_run', $run->id);
        }

        return response()->json([
            'run' => $res['run'],
            'approval_item_id' => $res['approval_item_id'],
            'rule_code' => $res['rule_code'],
        ]);
    }

    public function decide(Request $request, string $runId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $run = AssetDepreciationRun::query()->where('tenant_id', $tenant->id)->find($runId);
        if (! $run instanceof AssetDepreciationRun) {
            return response()->json(['error' => 'DEPRECIATION_RUN_NOT_FOUND', 'message' => 'Depreciation run not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:APPROVE,REQUEST_REVISION,REQUEST_CHANGES,REJECT'],
            'decision_notes' => ['nullable', 'string', 'max:1000'],
            'version' => ['nullable', 'integer', 'min:1'],
            'online_pin' => ['nullable', 'string'],
            'override_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $res = $this->depreciationAction->decideRun(
            tenant: $tenant,
            actor: $actor,
            run: $run,
            decision: (string) $validated['decision'],
            data: $validated,
            ipAddress: $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_depreciation_run', $run->id);
        }

        return response()->json([
            'run' => $res['run'],
            'approval_status' => $res['approval_status'],
        ]);
    }
}
