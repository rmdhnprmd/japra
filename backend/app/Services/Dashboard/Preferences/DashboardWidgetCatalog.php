<?php

declare(strict_types=1);

namespace App\Services\Dashboard\Preferences;

use App\Services\Dashboard\DashboardViewModeResolver;
use App\Services\Dashboard\OperationalTaskCountersAggregator;

/**
 * Authoritative backend catalog of dashboard widgets per view_mode.
 * Used for payload validation, col_span clamping, and default layout generation.
 */
final class DashboardWidgetCatalog
{
    /**
     * Allowed 12-column bento snap increments.
     *
     * @var list<int>
     */
    public const ALLOWED_COL_SPANS = [3, 4, 6, 8, 9, 12];

    /**
     * Allowed vertical bento row spans.
     *
     * @var list<int>
     */
    public const ALLOWED_ROW_SPANS = [1, 2, 3];

    public const DEFAULT_ROW_SPAN = 1;

    /**
     * @return list<array{id: string, default_col_span: int, min_col_span: int, max_col_span: int, default_visible: bool}>
     */
    public function forViewMode(string $viewMode): array
    {
        return match ($viewMode) {
            DashboardViewModeResolver::VIEW_EXECUTIVE_TA => $this->executiveWidgets(),
            DashboardViewModeResolver::VIEW_BRANCH_MANAGER => $this->branchManagerWidgets(),
            default => $this->operationalStaffWidgets(),
        };
    }

    /**
     * @return array<string, array{id: string, default_col_span: int, min_col_span: int, max_col_span: int, default_visible: bool}>
     */
    public function indexedForViewMode(string $viewMode): array
    {
        $indexed = [];
        foreach ($this->forViewMode($viewMode) as $widget) {
            $indexed[$widget['id']] = $widget;
        }

        return $indexed;
    }

    /**
     * @return list<array{id: string, visible: bool, col_span: int, row_span: int}>
     */
    public function defaultLayout(string $viewMode): array
    {
        return array_map(
            static fn (array $widget): array => [
                'id' => $widget['id'],
                'visible' => $widget['default_visible'],
                'col_span' => $widget['default_col_span'],
                'row_span' => self::DEFAULT_ROW_SPAN,
            ],
            $this->forViewMode($viewMode)
        );
    }

    /**
     * @return list<array{id: string, default_col_span: int, min_col_span: int, max_col_span: int, default_visible: bool}>
     */
    private function executiveWidgets(): array
    {
        return [
            $this->def('kpi_radar', 4, 4, 12),
            $this->def('sales_trend_14d', 4, 4, 12),
            $this->def('ar_ap_summary', 4, 4, 12),
            $this->def('top_branches', 4, 4, 12),
            $this->def('monthly_sales_target', 8, 4, 12),
            $this->def('approval_health', 4, 4, 12),
            $this->def('pos_traffic_heatmap', 8, 6, 12),
            $this->def('branch_liquidity', 6, 4, 12),
            $this->def('control_alerts', 6, 4, 12),
            $this->def('top_products_30d', 4, 4, 12),
            $this->def('payment_method_mix', 4, 3, 12),
            $this->def('ar_ap_aging', 4, 4, 12),
            $this->def('pos_risk_monitor', 6, 4, 12),
            $this->def('closing_readiness', 6, 4, 12),
            $this->def('people_strip', 12, 6, 12),
        ];
    }

    /**
     * @return list<array{id: string, default_col_span: int, min_col_span: int, max_col_span: int, default_visible: bool}>
     */
    private function branchManagerWidgets(): array
    {
        return [
            $this->def('sales_trend_14d', 4, 4, 12),
            $this->def('ops_pos_health', 4, 4, 12),
            $this->def('branch_ar_ap_team', 4, 4, 12),
            $this->def('live_shifts', 4, 4, 12),
            $this->def('today_attendance', 4, 4, 12),
            $this->def('payment_method_mix', 4, 3, 12),
            $this->def('kpi_radar', 4, 4, 12),
            $this->def('pos_traffic_heatmap', 8, 6, 12),
            $this->def('monthly_sales_target', 6, 4, 12),
            $this->def('low_stock_alerts', 6, 4, 12),
            $this->def('inbound_queue', 6, 4, 12),
            $this->def('top_moving_skus', 6, 4, 12),
            $this->def('projects_summary', 6, 4, 12),
        ];
    }

    /**
     * @return list<array{id: string, default_col_span: int, min_col_span: int, max_col_span: int, default_visible: bool}>
     */
    private function operationalStaffWidgets(): array
    {
        $counterWidgets = array_map(
            fn (string $id): array => $this->def($id, 3, 3, 12),
            OperationalTaskCountersAggregator::COUNTER_WIDGET_IDS
        );

        return [
            ...$counterWidgets,
            $this->def('cashier_workspace', 6, 4, 12),
            $this->def('ar_ap_aging', 6, 4, 12),
            $this->def('closing_readiness', 6, 4, 12),
            $this->def('accountant_queue', 6, 4, 12),
            $this->def('purchasing_tracker', 6, 4, 12),
            $this->def('inbound_queue', 6, 4, 12),
            $this->def('warehouse_outbound', 6, 4, 12),
            $this->def('critical_stock', 6, 4, 12),
            $this->def('sales_pipeline', 6, 4, 12),
            $this->def('today_attendance', 6, 4, 12),
            $this->def('hr_operations', 6, 4, 12),
            $this->def('projects_summary', 6, 4, 12),
            $this->def('my_submissions', 6, 4, 12),
            $this->def('my_attendance', 6, 4, 12),
        ];
    }

    /**
     * @return array{id: string, default_col_span: int, min_col_span: int, max_col_span: int, default_visible: bool}
     */
    private function def(
        string $id,
        int $defaultColSpan,
        int $minColSpan,
        int $maxColSpan,
        bool $defaultVisible = true,
    ): array {
        return [
            'id' => $id,
            'default_col_span' => $defaultColSpan,
            'min_col_span' => $minColSpan,
            'max_col_span' => $maxColSpan,
            'default_visible' => $defaultVisible,
        ];
    }
}
