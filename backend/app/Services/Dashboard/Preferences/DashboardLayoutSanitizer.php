<?php

declare(strict_types=1);

namespace App\Services\Dashboard\Preferences;

/**
 * Sanitizes and reconciles user dashboard layouts & Quick Access preferences
 * against the authoritative DashboardWidgetCatalog for the actor's view_mode.
 */
final class DashboardLayoutSanitizer
{
    public const MAX_QUICK_ACCESS_ITEMS = 24;

    public function __construct(
        private readonly DashboardWidgetCatalog $catalog,
    ) {}

    /**
     * @param  array<int, mixed>|null  $rawLayout
     * @return list<array{id: string, visible: bool, col_span: int, row_span: int}>
     */
    public function sanitizeWidgetsLayout(string $viewMode, ?array $rawLayout): array
    {
        $catalogEntries = $this->catalog->forViewMode($viewMode);
        $indexedCatalog = $this->catalog->indexedForViewMode($viewMode);

        if ($rawLayout === null || $rawLayout === []) {
            return $this->catalog->defaultLayout($viewMode);
        }

        $sanitized = [];
        $seen = [];

        foreach ($rawLayout as $item) {
            if (! is_array($item)) {
                continue;
            }

            $id = isset($item['id']) && is_string($item['id']) ? trim($item['id']) : '';
            if ($id === '' || ! isset($indexedCatalog[$id]) || isset($seen[$id])) {
                continue;
            }

            $meta = $indexedCatalog[$id];
            $visible = array_key_exists('visible', $item) ? (bool) $item['visible'] : $meta['default_visible'];
            $rawSpan = isset($item['col_span']) && is_numeric($item['col_span'])
                ? (int) $item['col_span']
                : $meta['default_col_span'];
            $rawRowSpan = isset($item['row_span']) && is_numeric($item['row_span'])
                ? (int) $item['row_span']
                : DashboardWidgetCatalog::DEFAULT_ROW_SPAN;

            $sanitized[] = [
                'id' => $id,
                'visible' => $visible,
                'col_span' => $this->clampColSpan($rawSpan, $meta['min_col_span'], $meta['max_col_span']),
                'row_span' => $this->clampRowSpan($rawRowSpan),
            ];
            $seen[$id] = true;
        }

        // Forward-compatibility: append any newly added catalog widgets not present in saved layout
        foreach ($catalogEntries as $meta) {
            if (! isset($seen[$meta['id']])) {
                $sanitized[] = [
                    'id' => $meta['id'],
                    'visible' => $meta['default_visible'],
                    'col_span' => $meta['default_col_span'],
                    'row_span' => DashboardWidgetCatalog::DEFAULT_ROW_SPAN,
                ];
            }
        }

        return $sanitized;
    }

    /**
     * @param  array<string, mixed>|null  $rawQuickAccess
     * @return array{enabled: bool, items: list<string>|null}
     */
    public function sanitizeQuickAccess(?array $rawQuickAccess): array
    {
        if ($rawQuickAccess === null) {
            return [
                'enabled' => true,
                'items' => null,
            ];
        }

        $enabled = array_key_exists('enabled', $rawQuickAccess)
            ? (bool) $rawQuickAccess['enabled']
            : true;

        if (! array_key_exists('items', $rawQuickAccess) || $rawQuickAccess['items'] === null) {
            return [
                'enabled' => $enabled,
                'items' => null,
            ];
        }

        if (! is_array($rawQuickAccess['items'])) {
            return [
                'enabled' => $enabled,
                'items' => null,
            ];
        }

        $cleanItems = [];
        $seen = [];

        foreach ($rawQuickAccess['items'] as $path) {
            if (! is_string($path)) {
                continue;
            }

            $normalized = trim($path);
            if (! $this->isSafeInternalPath($normalized) || isset($seen[$normalized])) {
                continue;
            }

            $cleanItems[] = $normalized;
            $seen[$normalized] = true;

            if (count($cleanItems) >= self::MAX_QUICK_ACCESS_ITEMS) {
                break;
            }
        }

        return [
            'enabled' => $enabled,
            'items' => $cleanItems,
        ];
    }

    private function clampColSpan(int $value, int $min, int $max): int
    {
        $validSteps = array_values(array_filter(
            DashboardWidgetCatalog::ALLOWED_COL_SPANS,
            static fn (int $span): bool => $span >= $min && $span <= $max
        ));

        if ($validSteps === []) {
            return max($min, min($max, $value));
        }

        $closest = $validSteps[0];
        $minDiff = abs($value - $closest);

        foreach ($validSteps as $step) {
            $diff = abs($value - $step);
            if ($diff < $minDiff) {
                $minDiff = $diff;
                $closest = $step;
            }
        }

        return $closest;
    }

    private function clampRowSpan(int $value): int
    {
        $min = min(DashboardWidgetCatalog::ALLOWED_ROW_SPANS);
        $max = max(DashboardWidgetCatalog::ALLOWED_ROW_SPANS);

        return max($min, min($max, $value));
    }

    private function isSafeInternalPath(string $path): bool
    {
        if ($path === '' || strlen($path) > 120) {
            return false;
        }

        if (str_contains($path, '..') || str_contains($path, '//')) {
            return false;
        }

        return preg_match('/^\/[a-z0-9\/_?=&-]+$/', $path) === 1;
    }
}
