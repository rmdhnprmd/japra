<?php

declare(strict_types=1);

use App\Services\Dashboard\DashboardViewModeResolver;
use App\Services\Dashboard\OperationalTaskCountersAggregator;
use App\Services\Dashboard\Preferences\DashboardLayoutSanitizer;
use App\Services\Dashboard\Preferences\DashboardWidgetCatalog;

it('returns canonical default layout when raw layout is null or empty', function (): void {
    $catalog = new DashboardWidgetCatalog;
    $sanitizer = new DashboardLayoutSanitizer($catalog);

    $defaultExec = $sanitizer->sanitizeWidgetsLayout(DashboardViewModeResolver::VIEW_EXECUTIVE_TA, null);
    expect($defaultExec)->toHaveCount(15);
    expect($defaultExec[0])->toBe([
        'id' => 'kpi_radar',
        'visible' => true,
        'col_span' => 4,
        'row_span' => 1,
    ]);
});

it('strips unauthorized widget ids, deduplicates, clamps col_span, and appends missing catalog widgets', function (): void {
    $catalog = new DashboardWidgetCatalog;
    $sanitizer = new DashboardLayoutSanitizer($catalog);

    $result = $sanitizer->sanitizeWidgetsLayout(DashboardViewModeResolver::VIEW_BRANCH_MANAGER, [
        // Executive-only widget must be stripped
        ['id' => 'people_strip', 'visible' => true, 'col_span' => 12],
        // Unknown widget must be stripped
        ['id' => 'fake_widget', 'visible' => true, 'col_span' => 6],
        // Valid widget with out-of-range col_span (2 -> clamps to min 4) & row_span (9 -> clamps to max 3)
        ['id' => 'low_stock_alerts', 'visible' => false, 'col_span' => 2, 'row_span' => 9],
        // Duplicate must be ignored
        ['id' => 'low_stock_alerts', 'visible' => true, 'col_span' => 12, 'row_span' => 2],
        // Valid widget with non-snap col_span (5 -> clamps to min 6) & omitted row_span (defaults to 1)
        ['id' => 'pos_traffic_heatmap', 'visible' => true, 'col_span' => 5],
    ]);

    $ids = array_column($result, 'id');
    expect($ids)->not->toContain('people_strip');
    expect($ids)->not->toContain('fake_widget');
    expect($ids[0])->toBe('low_stock_alerts');
    expect($ids[1])->toBe('pos_traffic_heatmap');
    expect($result[0])->toBe(['id' => 'low_stock_alerts', 'visible' => false, 'col_span' => 4, 'row_span' => 3]);
    expect($result[1])->toBe(['id' => 'pos_traffic_heatmap', 'visible' => true, 'col_span' => 6, 'row_span' => 1]);
    // Forward-compat: all 13 branch manager catalog widgets are present
    expect($result)->toHaveCount(13);
});

it('sanitizes quick_access paths and blocks external or traversal urls', function (): void {
    $sanitizer = new DashboardLayoutSanitizer(new DashboardWidgetCatalog);

    $defaultQa = $sanitizer->sanitizeQuickAccess(null);
    expect($defaultQa)->toBe(['enabled' => true, 'items' => null]);

    $sanitized = $sanitizer->sanitizeQuickAccess([
        'enabled' => false,
        'items' => [
            '/inventory',
            '/pos?tab=orders',
            '/inventory', // duplicate
            'https://evil.com/phish',
            '//evil.com/redirect',
            '/../etc/passwd',
            'javascript:alert(1)',
            '/finance',
        ],
    ]);

    expect($sanitized)->toBe([
        'enabled' => false,
        'items' => ['/inventory', '/pos?tab=orders', '/finance'],
    ]);
});

it('registers individual operational task counter widgets and strips legacy grouped task_counters id', function (): void {
    $catalog = new DashboardWidgetCatalog;
    $sanitizer = new DashboardLayoutSanitizer($catalog);

    $defaultStaff = $sanitizer->sanitizeWidgetsLayout(DashboardViewModeResolver::VIEW_OPERATIONAL_STAFF, null);
    $expectedCount = count(OperationalTaskCountersAggregator::COUNTER_WIDGET_IDS) + 14;

    expect($defaultStaff)->toHaveCount($expectedCount);
    expect($defaultStaff[0])->toBe([
        'id' => OperationalTaskCountersAggregator::COUNTER_WIDGET_IDS[0],
        'visible' => true,
        'col_span' => 3,
        'row_span' => 1,
    ]);

    // Legacy saved layout with old grouped 'task_counters' id must be stripped cleanly
    $migrated = $sanitizer->sanitizeWidgetsLayout(DashboardViewModeResolver::VIEW_OPERATIONAL_STAFF, [
        ['id' => 'task_counters', 'visible' => true, 'col_span' => 12, 'row_span' => 1],
        ['id' => 'counter_ap_bills_due', 'visible' => false, 'col_span' => 4, 'row_span' => 1],
    ]);

    $ids = array_column($migrated, 'id');
    expect($ids)->not->toContain('task_counters');
    expect($migrated[0])->toBe([
        'id' => 'counter_ap_bills_due',
        'visible' => false,
        'col_span' => 4,
        'row_span' => 1,
    ]);
    expect($migrated)->toHaveCount($expectedCount);
});
