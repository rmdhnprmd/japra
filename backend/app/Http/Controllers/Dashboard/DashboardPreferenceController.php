<?php

declare(strict_types=1);

namespace App\Http\Controllers\Dashboard;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Services\Dashboard\Preferences\DashboardPreferenceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardPreferenceController extends Controller
{
    public function __construct(
        private readonly DashboardPreferenceService $preferenceService,
    ) {}

    #[RequiresPrimaryRead]
    public function show(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        return response()->json(
            $this->preferenceService->getForActor($tenant, $actor)
        );
    }

    public function update(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        $validated = $request->validate([
            'widgets_layout' => ['required', 'array', 'max:50'],
            'widgets_layout.*.id' => ['required', 'string', 'max:64'],
            'widgets_layout.*.visible' => ['required', 'boolean'],
            'widgets_layout.*.col_span' => ['required', 'integer', 'min:1', 'max:12'],
            'widgets_layout.*.row_span' => ['sometimes', 'integer', 'min:1', 'max:3'],
            'quick_access' => ['required', 'array'],
            'quick_access.enabled' => ['required', 'boolean'],
            'quick_access.items' => ['nullable', 'array', 'max:32'],
            'quick_access.items.*' => ['string', 'max:120'],
        ]);

        return response()->json(
            $this->preferenceService->saveForActor($tenant, $actor, $validated)
        );
    }

    public function reset(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        return response()->json(
            $this->preferenceService->resetForActor($tenant, $actor)
        );
    }
}
