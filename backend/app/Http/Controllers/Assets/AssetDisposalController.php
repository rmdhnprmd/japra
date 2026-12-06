<?php

declare(strict_types=1);

namespace App\Http\Controllers\Assets;

use App\Actions\Assets\ManageAssetDisposalAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Assets\StoreAssetDisposalRequest;
use App\Models\AssetDisposal;
use App\Models\Branch;
use App\Models\FixedAsset;
use App\Services\Assets\AssetAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AssetDisposalController extends Controller
{
    public function __construct(
        private readonly AssetAccessService $access,
        private readonly ManageAssetDisposalAction $disposalAction,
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
            return $this->respondFailure($auth, $request, $actor, 'asset_disposal');
        }

        $branchScope = $auth['branch'] instanceof Branch ? $auth['branch']->id : $requestedBranchId;

        return response()->json([
            'disposals' => $this->disposalAction->listDisposals($tenant, $branchScope),
        ]);
    }

    public function dispose(StoreAssetDisposalRequest $request, string $assetId): JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'asset_disposal', $asset->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $res = $this->disposalAction->requestDisposal($tenant, $branch, $actor, $asset, $request->validated(), $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_disposal', $asset->id);
        }

        return response()->json(['disposal' => $res['disposal']], Response::HTTP_CREATED);
    }

    public function verifyBookValue(Request $request, string $disposalId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $disposal = AssetDisposal::query()->where('tenant_id', $tenant->id)->find($disposalId);
        if (! $disposal instanceof AssetDisposal) {
            return response()->json(['error' => 'DISPOSAL_NOT_FOUND', 'message' => 'Asset disposal request not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.verify_depreciation', 'assets.manage'],
            requestedBranchId: $disposal->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_disposal', $disposal->id);
        }

        $validated = $request->validate([
            'verification_notes' => ['nullable', 'string', 'max:1000'],
            'auto_submit' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $res = $this->disposalAction->verifyBookValue($tenant, $actor, $disposal, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_disposal', $disposal->id);
        }

        $payload = ['disposal' => $res['disposal']];
        if (array_key_exists('approval_item_id', $res)) {
            $payload['approval_item_id'] = $res['approval_item_id'];
            $payload['tier_level'] = $res['tier_level'];
            $payload['approval_status'] = $res['approval_status'];
            $payload['rule_code'] = $res['rule_code'];
        }

        return response()->json($payload);
    }

    public function submit(Request $request, string $disposalId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $disposal = AssetDisposal::query()->where('tenant_id', $tenant->id)->find($disposalId);
        if (! $disposal instanceof AssetDisposal) {
            return response()->json(['error' => 'DISPOSAL_NOT_FOUND', 'message' => 'Asset disposal request not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->access->authorizeAny(
            tenant: $tenant,
            actor: $actor,
            anyPermissions: ['assets.manage', 'assets.verify_depreciation'],
            requestedBranchId: $disposal->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'asset_disposal', $disposal->id);
        }

        $validated = $request->validate([
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $res = $this->disposalAction->submitForApproval($tenant, $actor, $disposal, $validated, $request->ip());
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_disposal', $disposal->id);
        }

        return response()->json([
            'disposal' => $res['disposal'],
            'approval_item_id' => $res['approval_item_id'],
            'tier_level' => $res['tier_level'],
            'approval_status' => $res['approval_status'],
            'rule_code' => $res['rule_code'],
        ]);
    }

    public function decide(Request $request, string $disposalId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if ($block = $this->access->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $disposal = AssetDisposal::query()->where('tenant_id', $tenant->id)->find($disposalId);
        if (! $disposal instanceof AssetDisposal) {
            return response()->json(['error' => 'DISPOSAL_NOT_FOUND', 'message' => 'Asset disposal request not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:APPROVE,REQUEST_REVISION,REQUEST_CHANGES,REJECT'],
            'decision_notes' => ['nullable', 'string', 'max:1000'],
            'version' => ['nullable', 'integer', 'min:1'],
            'online_pin' => ['nullable', 'string'],
            'override_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $res = $this->disposalAction->decide(
            tenant: $tenant,
            actor: $actor,
            disposal: $disposal,
            decision: (string) $validated['decision'],
            data: $validated,
            ipAddress: $request->ip(),
        );
        if (! $res['ok']) {
            return $this->respondFailure($res, $request, $actor, 'asset_disposal', $disposal->id);
        }

        return response()->json([
            'disposal' => $res['disposal'],
            'approval_status' => $res['approval_status'],
            'escalated' => $res['escalated'],
        ]);
    }
}
