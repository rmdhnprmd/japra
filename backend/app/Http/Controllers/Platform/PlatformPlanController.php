<?php

declare(strict_types=1);

namespace App\Http\Controllers\Platform;

use App\Actions\Platform\ManagePlatformPlansAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PlatformPlanController extends Controller
{
    public function __construct(
        private readonly ManagePlatformPlansAction $plansAction,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json(['plans' => $this->plansAction->listPlans()]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:30'],
            'name' => ['required', 'string', 'max:100'],
            'monthly_price_per_branch' => ['required', 'numeric', 'min:0'],
            'max_branches' => ['nullable', 'integer', 'min:1'],
            'max_business_units' => ['nullable', 'integer', 'min:1'],
            'max_pos_devices_per_branch' => ['nullable', 'integer', 'min:1'],
            'included_modules' => ['sometimes', 'array'],
            'included_modules.*' => ['string', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        return response()->json(
            ['plan' => $this->plansAction->createPlan($actor, $validated, $request->ip())],
            Response::HTTP_CREATED,
        );
    }

    public function update(Request $request, string $planId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'monthly_price_per_branch' => ['sometimes', 'numeric', 'min:0'],
            'max_branches' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'max_business_units' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'max_pos_devices_per_branch' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'included_modules' => ['sometimes', 'array'],
            'included_modules.*' => ['string', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $updated = $this->plansAction->updatePlan($actor, $planId, $validated, $request->ip());
        if ($updated === null) {
            return response()->json(['error' => 'PLAN_NOT_FOUND', 'message' => 'Plan not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['plan' => $updated]);
    }
}
