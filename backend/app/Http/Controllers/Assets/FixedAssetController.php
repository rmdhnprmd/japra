<?php

declare(strict_types=1);

namespace App\Http\Controllers\Assets;

use App\Actions\Assets\ManageFixedAssetAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Assets\StoreFixedAssetRequest;
use App\Models\Branch;
use App\Models\FixedAsset;
use App\Services\Assets\AssetAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class FixedAssetController extends Controller
{
    public function __construct(
        private readonly AssetAccessService $access,
        private readonly ManageFixedAssetAction $assetAction,
    ) {}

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
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;
        $status = $request->query('status') ? (string) $request->query('status') : null;
        $category = $request->query('category') ? (string) $request->query('category') : null;
        $search = $request->query('q') ? (string) $request->query('q') : null;

        return response()->json($this->assetAction->overview($tenant, $branchScope, $status, $category, $search));
    }

    public function show(Request $request, string $assetId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $asset = FixedAsset::query()->where('tenant_id', $tenant->id)->find($assetId);
        if (! $asset instanceof FixedAsset) {
            return response()->json(['error' => 'ASSET_NOT_FOUND', 'message' => 'Fixed asset not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.view', 'assets.manage', 'assets.verify_depreciation'],
            requestedBranchId: $asset->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset', $asset->id);
        }

        return response()->json($this->assetAction->show($tenant, $asset->id));
    }

    public function tag(Request $request, string $assetId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $asset = FixedAsset::query()->where('tenant_id', $tenant->id)->find($assetId);
        if (! $asset instanceof FixedAsset) {
            return response()->json(['error' => 'ASSET_NOT_FOUND', 'message' => 'Fixed asset not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.view', 'assets.manage', 'assets.verify_depreciation'],
            requestedBranchId: $asset->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset', $asset->id);
        }

        return response()->json(['tag_payload' => $this->assetAction->buildTagPayload($asset)]);
    }

    public function scanByTag(Request $request, string $tagCode): JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;
        $detail = $this->assetAction->findByTag($tenant, $tagCode, $branchScope);
        if ($detail === null) {
            return response()->json(['error' => 'ASSET_TAG_NOT_FOUND', 'message' => 'No asset matched that tag or asset code.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json($detail);
    }

    public function store(StoreFixedAssetRequest $request): JsonResponse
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
            anyPermissions: ['assets.manage'],
            requestedBranchId: $requestedBranchId,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->assetAction->create($tenant, $branch, $actor, $data, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'fixed_asset');
        }

        return response()->json($res['detail'], Response::HTTP_CREATED);
    }

    public function update(Request $request, string $assetId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $asset = FixedAsset::query()->where('tenant_id', $tenant->id)->find($assetId);
        if (! $asset instanceof FixedAsset) {
            return response()->json(['error' => 'ASSET_NOT_FOUND', 'message' => 'Fixed asset not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage'],
            requestedBranchId: $asset->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset', $asset->id);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:180'],
            'category' => ['nullable', 'string', 'max:80'],
            'location_label' => ['nullable', 'string', 'max:150'],
            'serial_number' => ['nullable', 'string', 'max:120'],
            'total_units' => ['nullable', 'numeric', 'gt:0'],
            'fiscal_group' => ['nullable', 'string', 'in:KEL_1,KEL_2,KEL_3,KEL_4,BANGUNAN_PERMANEN,BANGUNAN_NON_PERMANEN'],
            'fiscal_depreciation_method' => ['nullable', 'string', 'in:FISCAL_STRAIGHT_LINE,FISCAL_DECLINING_BALANCE'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $res = $this->assetAction->update($tenant, $actor, $asset, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'fixed_asset', $asset->id);
        }

        return response()->json($res['detail']);
    }

    public function activate(Request $request, string $assetId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $asset = FixedAsset::query()->where('tenant_id', $tenant->id)->find($assetId);
        if (! $asset instanceof FixedAsset) {
            return response()->json(['error' => 'ASSET_NOT_FOUND', 'message' => 'Fixed asset not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage'],
            requestedBranchId: $asset->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset', $asset->id);
        }

        $validated = $request->validate([
            'in_service_date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $res = $this->assetAction->activate($tenant, $actor, $asset, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'fixed_asset', $asset->id);
        }

        return response()->json($res['detail']);
    }

    public function dualBook(Request $request, string $assetId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $asset = FixedAsset::query()->where('tenant_id', $tenant->id)->find($assetId);
        if (! $asset instanceof FixedAsset) {
            return response()->json(['error' => 'ASSET_NOT_FOUND', 'message' => 'Fixed asset not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.view', 'assets.manage', 'assets.verify_depreciation'],
            requestedBranchId: $asset->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset', $asset->id);
        }

        return response()->json($this->assetAction->dualBook($asset));
    }

    public function fiscalReconciliation(Request $request): JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset');
        }

        $validated = $request->validate([
            'fiscal_year' => ['nullable', 'integer', 'min:1990', 'max:2200'],
        ]);
        $fiscalYear = (int) ($validated['fiscal_year'] ?? now()->year);
        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;

        return response()->json($this->assetAction->fiscalReconciliation($tenant, $branchScope, $fiscalYear));
    }

    public function exportFiscalReconciliation(Request $request): Response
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
            return $this->respondFailure($auth, $request, $actor, 'fixed_asset');
        }

        $validated = $request->validate([
            'fiscal_year' => ['nullable', 'integer', 'min:1990', 'max:2200'],
        ]);
        $fiscalYear = (int) ($validated['fiscal_year'] ?? now()->year);
        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;
        $csv = $this->assetAction->exportFiscalReconciliationCsv($tenant, $branchScope, $fiscalYear);

        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => sprintf('attachment; filename="rekonsiliasi-penyusutan-fiskal-%d.csv"', $fiscalYear),
        ]);
    }
}
