<?php

declare(strict_types=1);

namespace App\Services\Dashboard\Preferences;

use App\Models\Tenant;
use App\Models\User;
use App\Models\UserDashboardPreference;
use App\Services\Dashboard\DashboardViewModeResolver;

final class DashboardPreferenceService
{
    public const SCHEMA_VERSION = 1;

    public function __construct(
        private readonly DashboardViewModeResolver $viewModeResolver,
        private readonly DashboardLayoutSanitizer $sanitizer,
    ) {}

    /**
     * @return array{
     *   view_mode: string,
     *   widgets_layout: list<array{id: string, visible: bool, col_span: int}>,
     *   quick_access: array{enabled: bool, items: list<string>|null},
     *   is_customized: bool,
     *   updated_at: string|null
     * }
     */
    public function getForActor(Tenant $tenant, User $actor): array
    {
        $viewMode = $this->viewModeResolver->resolve($actor);

        $record = UserDashboardPreference::query()
            ->where('tenant_id', $tenant->id)
            ->where('user_id', $actor->id)
            ->where('view_mode', $viewMode)
            ->first();

        if ($record === null) {
            return $this->buildDefaultPayload($viewMode);
        }

        return [
            'view_mode' => $viewMode,
            'widgets_layout' => $this->sanitizer->sanitizeWidgetsLayout(
                $viewMode,
                is_array($record->widgets_layout) ? $record->widgets_layout : null
            ),
            'quick_access' => $this->sanitizer->sanitizeQuickAccess(
                is_array($record->quick_access) ? $record->quick_access : null
            ),
            'is_customized' => true,
            'updated_at' => $record->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{
     *   view_mode: string,
     *   widgets_layout: list<array{id: string, visible: bool, col_span: int}>,
     *   quick_access: array{enabled: bool, items: list<string>|null},
     *   is_customized: bool,
     *   updated_at: string|null
     * }
     */
    public function saveForActor(Tenant $tenant, User $actor, array $payload): array
    {
        $viewMode = $this->viewModeResolver->resolve($actor);

        $sanitizedWidgets = $this->sanitizer->sanitizeWidgetsLayout(
            $viewMode,
            isset($payload['widgets_layout']) && is_array($payload['widgets_layout'])
                ? $payload['widgets_layout']
                : null
        );

        $sanitizedQuickAccess = $this->sanitizer->sanitizeQuickAccess(
            isset($payload['quick_access']) && is_array($payload['quick_access'])
                ? $payload['quick_access']
                : null
        );

        $record = UserDashboardPreference::query()->updateOrCreate(
            [
                'tenant_id' => $tenant->id,
                'user_id' => $actor->id,
                'view_mode' => $viewMode,
            ],
            [
                'widgets_layout' => $sanitizedWidgets,
                'quick_access' => $sanitizedQuickAccess,
                'schema_version' => self::SCHEMA_VERSION,
            ]
        );

        $record->refresh();

        return [
            'view_mode' => $viewMode,
            'widgets_layout' => $sanitizedWidgets,
            'quick_access' => $sanitizedQuickAccess,
            'is_customized' => true,
            'updated_at' => $record->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @return array{
     *   view_mode: string,
     *   widgets_layout: list<array{id: string, visible: bool, col_span: int}>,
     *   quick_access: array{enabled: bool, items: list<string>|null},
     *   is_customized: bool,
     *   updated_at: string|null
     * }
     */
    public function resetForActor(Tenant $tenant, User $actor): array
    {
        $viewMode = $this->viewModeResolver->resolve($actor);

        UserDashboardPreference::query()
            ->where('tenant_id', $tenant->id)
            ->where('user_id', $actor->id)
            ->where('view_mode', $viewMode)
            ->delete();

        return $this->buildDefaultPayload($viewMode);
    }

    /**
     * @return array{
     *   view_mode: string,
     *   widgets_layout: list<array{id: string, visible: bool, col_span: int}>,
     *   quick_access: array{enabled: bool, items: list<string>|null},
     *   is_customized: bool,
     *   updated_at: string|null
     * }
     */
    private function buildDefaultPayload(string $viewMode): array
    {
        return [
            'view_mode' => $viewMode,
            'widgets_layout' => $this->sanitizer->sanitizeWidgetsLayout($viewMode, null),
            'quick_access' => $this->sanitizer->sanitizeQuickAccess(null),
            'is_customized' => false,
            'updated_at' => null,
        ];
    }
}
