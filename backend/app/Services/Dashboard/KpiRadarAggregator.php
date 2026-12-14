<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Computes 5-axis percentage KPI radar telemetry vs targets for Executive and Branch dashboards.
 */
final class KpiRadarAggregator
{
    /**
     * @return array{
     *   subtitle: string,
     *   header_href: string,
     *   below_target_count: int,
     *   priority_action: array{label: string, href: string}|null,
     *   axes: list<array{
     *     key: string,
     *     label: string,
     *     value_pct: int,
     *     target_pct: int,
     *     gap_count: int,
     *     action_label: string,
     *     action_href: string
     *   }>
     * }
     */
    public function buildForExecutive(string $tenantId, ?string $branchId, int $activeSodWarningsCount): array
    {
        $scopedBranch = $branchId !== null && $branchId !== '' ? $branchId : null;

        $axes = [
            $this->computeSlaOnTimeAxis($tenantId, $scopedBranch),
            $this->computeStockHealthAxis($tenantId, $scopedBranch),
            $this->computeArCollectionAxis($tenantId, $scopedBranch),
            $this->computePosSyncAxis($tenantId, $scopedBranch),
            $this->computeGovernanceAxis($activeSodWarningsCount),
        ];

        return $this->finalizePayload('Last 30 days vs target', '/finance/reports', $axes);
    }

    /**
     * @return array{
     *   subtitle: string,
     *   header_href: string,
     *   below_target_count: int,
     *   priority_action: array{label: string, href: string}|null,
     *   axes: list<array{
     *     key: string,
     *     label: string,
     *     value_pct: int,
     *     target_pct: int,
     *     gap_count: int,
     *     action_label: string,
     *     action_href: string
     *   }>
     * }
     */
    public function buildForBranch(string $tenantId, string $branchId): array
    {
        $axes = [
            $this->computeSlaOnTimeAxis($tenantId, $branchId),
            $this->computeStockHealthAxis($tenantId, $branchId),
            $this->computeArCollectionAxis($tenantId, $branchId),
            $this->computePosSyncAxis($tenantId, $branchId),
            $this->computeOrderFlowAxis($tenantId, $branchId),
        ];

        return $this->finalizePayload('Last 30 days vs target', '/approvals', $axes);
    }

    /**
     * @return array{key: string, label: string, value_pct: int, target_pct: int, gap_count: int, action_label: string, action_href: string}
     */
    private function computeSlaOnTimeAxis(string $tenantId, ?string $branchId): array
    {
        $row = DB::table('approval_items')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->selectRaw("
                COUNT(*) as total_items,
                COUNT(*) FILTER (WHERE status IN ('PENDING', 'ESCALATED') AND sla_paused_at IS NULL AND sla_due_at < CURRENT_TIMESTAMP) as overdue_items
            ")
            ->first();

        $total = (int) ($row->total_items ?? 0);
        $overdue = (int) ($row->overdue_items ?? 0);
        $pct = $total > 0 ? $this->clampPct((($total - $overdue) / $total) * 100) : 100;

        return [
            'key' => 'sla_on_time',
            'label' => 'SLA On-Time',
            'value_pct' => $pct,
            'target_pct' => 90,
            'gap_count' => $overdue,
            'action_label' => $overdue === 1
                ? 'Review 1 overdue approval'
                : "Review {$overdue} overdue approvals",
            'action_href' => '/approvals',
        ];
    }

    /**
     * @return array{key: string, label: string, value_pct: int, target_pct: int, gap_count: int, action_label: string, action_href: string}
     */
    private function computeStockHealthAxis(string $tenantId, ?string $branchId): array
    {
        $row = DB::table('branch_product_stocks')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('min_reorder_level', '>', 0)
            ->selectRaw('
                COUNT(*) as tracked_count,
                COUNT(*) FILTER (WHERE on_hand_qty <= min_reorder_level) as low_count
            ')
            ->first();

        $tracked = (int) ($row->tracked_count ?? 0);
        $low = (int) ($row->low_count ?? 0);
        $pct = $tracked > 0 ? $this->clampPct((($tracked - $low) / $tracked) * 100) : 100;

        return [
            'key' => 'stock_health',
            'label' => 'Stock Health',
            'value_pct' => $pct,
            'target_pct' => 90,
            'gap_count' => $low,
            'action_label' => $low === 1
                ? 'Restock 1 low-stock SKU'
                : "Restock {$low} low-stock SKUs",
            'action_href' => '/inventory/products',
        ];
    }

    /**
     * @return array{key: string, label: string, value_pct: int, target_pct: int, gap_count: int, action_label: string, action_href: string}
     */
    private function computeArCollectionAxis(string $tenantId, ?string $branchId): array
    {
        $since30d = now()->subDays(30);

        $row = DB::table('sales_invoices')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereNotIn('status', ['DRAFT', 'VOIDED'])
            ->where('created_at', '>=', $since30d)
            ->selectRaw("
                COALESCE(SUM(total_amount), 0) as total_billed,
                COALESCE(SUM(LEAST(total_amount, paid_amount + credited_amount)), 0) as total_settled,
                COUNT(*) FILTER (WHERE status IN ('ISSUED', 'PARTIALLY_PAID')) as open_count
            ")
            ->first();

        $billed = (float) ($row->total_billed ?? 0);
        $settled = (float) ($row->total_settled ?? 0);
        $openCount = (int) ($row->open_count ?? 0);
        $pct = $billed > 0 ? $this->clampPct(($settled / $billed) * 100) : 100;

        return [
            'key' => 'ar_collection',
            'label' => 'AR Collected',
            'value_pct' => $pct,
            'target_pct' => 85,
            'gap_count' => $openCount,
            'action_label' => $openCount === 1
                ? 'Follow up 1 open invoice'
                : "Follow up {$openCount} open invoices",
            'action_href' => '/sales/invoices',
        ];
    }

    /**
     * @return array{key: string, label: string, value_pct: int, target_pct: int, gap_count: int, action_label: string, action_href: string}
     */
    private function computePosSyncAxis(string $tenantId, ?string $branchId): array
    {
        $since30d = now()->subDays(30);

        $syncedCount = (int) DB::table('pos_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['COMMITTED', 'PAID'])
            ->where('transaction_timestamp', '>=', $since30d)
            ->count();

        $failedCount = (int) DB::table('pos_sync_failed_items')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('item_status', 'FAILED_PENDING')
            ->count();

        $total = $syncedCount + $failedCount;
        $pct = $total > 0 ? $this->clampPct(($syncedCount / $total) * 100) : 100;

        return [
            'key' => 'pos_sync',
            'label' => 'POS Sync',
            'value_pct' => $pct,
            'target_pct' => 95,
            'gap_count' => $failedCount,
            'action_label' => $failedCount === 1
                ? 'Retry 1 failed POS sync'
                : "Retry {$failedCount} failed POS syncs",
            'action_href' => '/pos',
        ];
    }

    /**
     * @return array{key: string, label: string, value_pct: int, target_pct: int, gap_count: int, action_label: string, action_href: string}
     */
    private function computeGovernanceAxis(int $activeSodWarningsCount): array
    {
        $issues = max(0, $activeSodWarningsCount);
        $pct = $this->clampPct(100 - ($issues * 10));

        return [
            'key' => 'governance',
            'label' => 'Governance',
            'value_pct' => $pct,
            'target_pct' => 95,
            'gap_count' => $issues,
            'action_label' => $issues === 1
                ? 'Resolve 1 control alert'
                : "Resolve {$issues} control alerts",
            'action_href' => '/workspace/controls',
        ];
    }

    /**
     * @return array{key: string, label: string, value_pct: int, target_pct: int, gap_count: int, action_label: string, action_href: string}
     */
    private function computeOrderFlowAxis(string $tenantId, string $branchId): array
    {
        $since30d = now()->subDays(30);

        $row = DB::table('sales_orders')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('created_at', '>=', $since30d)
            ->selectRaw("
                COUNT(*) as total_orders,
                COUNT(*) FILTER (WHERE status = 'PENDING_APPROVAL') as pending_orders
            ")
            ->first();

        $total = (int) ($row->total_orders ?? 0);
        $pending = (int) ($row->pending_orders ?? 0);
        $pct = $total > 0 ? $this->clampPct((($total - $pending) / $total) * 100) : 100;

        return [
            'key' => 'order_flow',
            'label' => 'Order Flow',
            'value_pct' => $pct,
            'target_pct' => 90,
            'gap_count' => $pending,
            'action_label' => $pending === 1
                ? 'Process 1 pending order'
                : "Process {$pending} pending orders",
            'action_href' => '/sales/orders',
        ];
    }

    /**
     * @param  list<array{
     *   key: string,
     *   label: string,
     *   value_pct: int,
     *   target_pct: int,
     *   gap_count: int,
     *   action_label: string,
     *   action_href: string
     * }>  $axes
     * @return array{
     *   subtitle: string,
     *   header_href: string,
     *   below_target_count: int,
     *   priority_action: array{label: string, href: string}|null,
     *   axes: list<array{
     *     key: string,
     *     label: string,
     *     value_pct: int,
     *     target_pct: int,
     *     gap_count: int,
     *     action_label: string,
     *     action_href: string
     *   }>
     * }
     */
    private function finalizePayload(string $subtitle, string $headerHref, array $axes): array
    {
        $belowTarget = [];
        foreach ($axes as $axis) {
            if ($axis['value_pct'] < $axis['target_pct']) {
                $belowTarget[] = $axis;
            }
        }

        usort(
            $belowTarget,
            static fn (array $a, array $b): int => ($b['target_pct'] - $b['value_pct']) <=> ($a['target_pct'] - $a['value_pct']),
        );

        $priorityAction = null;
        if ($belowTarget !== []) {
            $worst = $belowTarget[0];
            $priorityAction = [
                'label' => $worst['action_label'],
                'href' => $worst['action_href'],
            ];
        }

        return [
            'subtitle' => $subtitle,
            'header_href' => $headerHref,
            'below_target_count' => count($belowTarget),
            'priority_action' => $priorityAction,
            'axes' => $axes,
        ];
    }

    private function clampPct(float $value): int
    {
        return max(0, min(100, (int) round($value)));
    }
}
