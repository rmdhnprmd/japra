<?php

declare(strict_types=1);

namespace App\Http\Controllers\Platform;

use App\Actions\Platform\ManagePlatformModulesAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PlatformModuleController extends Controller
{
    public function __construct(
        private readonly ManagePlatformModulesAction $modulesAction,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json(['modules' => $this->modulesAction->listModules()]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:60'],
            'name' => ['required', 'string', 'max:120'],
            'category' => ['sometimes', 'string', 'in:CORE_ADDON,INDUSTRY_CUSTOM'],
            'description' => ['nullable', 'string', 'max:1000'],
            'monthly_price' => ['sometimes', 'numeric', 'min:0'],
            'eligible_tiers' => ['sometimes', 'array'],
            'eligible_tiers.*' => ['string', 'in:TRIAL,BASIC,BUSINESS,ENTERPRISE,CUSTOM'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        return response()->json(
            ['module' => $this->modulesAction->createModule($actor, $validated, $request->ip())],
            Response::HTTP_CREATED,
        );
    }

    public function update(Request $request, string $moduleId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'category' => ['sometimes', 'string', 'in:CORE_ADDON,INDUSTRY_CUSTOM'],
            'description' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'monthly_price' => ['sometimes', 'numeric', 'min:0'],
            'eligible_tiers' => ['sometimes', 'array'],
            'eligible_tiers.*' => ['string', 'in:TRIAL,BASIC,BUSINESS,ENTERPRISE,CUSTOM'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $updated = $this->modulesAction->updateModule($actor, $moduleId, $validated, $request->ip());
        if ($updated === null) {
            return response()->json(['error' => 'MODULE_NOT_FOUND', 'message' => 'Module not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['module' => $updated]);
    }

    public function upsertTenantEntitlement(Request $request, string $tenantId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'module_code' => ['required', 'string', 'max:60'],
            'is_enabled' => ['required', 'boolean'],
            'source' => ['sometimes', 'string', 'in:PLAN_INCLUDED,ADDON_SUBSCRIPTION,PLATFORM_OVERRIDE'],
            'expires_at' => ['nullable', 'date'],
        ]);

        return response()->json([
            'entitlement' => $this->modulesAction->upsertTenantEntitlement($actor, $tenantId, $validated, $request->ip()),
        ]);
    }
}
