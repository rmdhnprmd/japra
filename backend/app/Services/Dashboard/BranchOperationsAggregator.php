<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Builds Branch Manager operational widgets: Live Shift & Cashier Summary,
 * Today's Team Attendance & Leave (zero payroll PII), and Inbound & Stock Movement Queue.
 */
final class BranchOperationsAggregator
{
    /**
     * @return array{
     *   open_shifts_count: int,
     *   closed_today_count: int,
     *   active_cash_float: float,
     *   live_sales_total: float,
     *   shifts: list<array{
     *     id: string,
     *     shift_number: string,
     *     cashier_name: string,
     *     opened_at: string,
     *     opening_cash_float: float,
     *     orders_count: int,
     *     sales_total: float,
     *     is_cover_shift: bool
     *   }>
     * }
     */
    public function buildLiveShifts(string $tenantId, string $branchId, string $tz): array
    {
        $todayStartUtc = now()->setTimezone($tz)->startOfDay()->utc();
        $todayEndUtc = now()->setTimezone($tz)->endOfDay()->utc();

        $openShifts = DB::table('pos_shifts as ps')
            ->leftJoin('users as u', 'u.id', '=', 'ps.cashier_user_id')
            ->where('ps.tenant_id', $tenantId)
            ->where('ps.branch_id', $branchId)
            ->where('ps.status', 'OPEN')
            ->orderByDesc('ps.opened_at')
            ->limit(6)
            ->select([
                'ps.id',
                'ps.shift_number',
                'u.full_name as cashier_name',
                'ps.opened_at',
                'ps.opening_cash_float',
                'ps.is_cover_shift',
            ])
            ->get();

        $shiftIds = $openShifts->pluck('id')->all();

        $ordersByShift = [];
        if ($shiftIds !== []) {
            $orderRows = DB::table('pos_orders')
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->whereIn('pos_shift_id', $shiftIds)
                ->whereIn('status', ['COMMITTED', 'PAID'])
                ->groupBy('pos_shift_id')
                ->selectRaw('pos_shift_id, COUNT(*) as orders_count, COALESCE(SUM(total_amount), 0) as sales_total')
                ->get();

            foreach ($orderRows as $row) {
                $ordersByShift[(string) $row->pos_shift_id] = [
                    'orders_count' => (int) $row->orders_count,
                    'sales_total' => (float) $row->sales_total,
                ];
            }
        }

        $closedTodayCount = (int) DB::table('pos_shifts')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->whereIn('status', ['CLOSED', 'FORCE_CLOSED'])
            ->whereBetween('closed_at', [$todayStartUtc, $todayEndUtc])
            ->count();

        $activeCashFloat = 0.0;
        $liveSalesTotal = 0.0;
        $shifts = [];

        foreach ($openShifts as $shift) {
            $sid = (string) $shift->id;
            $float = (float) ($shift->opening_cash_float ?? 0);
            $stats = $ordersByShift[$sid] ?? ['orders_count' => 0, 'sales_total' => 0.0];

            $activeCashFloat += $float;
            $liveSalesTotal += $stats['sales_total'];

            $shifts[] = [
                'id' => $sid,
                'shift_number' => (string) ($shift->shift_number ?: substr($sid, 0, 8)),
                'cashier_name' => (string) ($shift->cashier_name ?: 'Cashier'),
                'opened_at' => (string) $shift->opened_at,
                'opening_cash_float' => round($float, 2),
                'orders_count' => $stats['orders_count'],
                'sales_total' => round($stats['sales_total'], 2),
                'is_cover_shift' => (bool) ($shift->is_cover_shift ?? false),
            ];
        }

        return [
            'open_shifts_count' => count($shifts),
            'closed_today_count' => $closedTodayCount,
            'active_cash_float' => round($activeCashFloat, 2),
            'live_sales_total' => round($liveSalesTotal, 2),
            'shifts' => $shifts,
        ];
    }

    /**
     * Strictly operational attendance & leave summary (zero salary/payroll PII).
     *
     * @return array{
     *   date: string,
     *   active_staff_count: int,
     *   scheduled_shifts_count: int,
     *   present_count: int,
     *   late_count: int,
     *   half_day_count: int,
     *   on_leave_count: int,
     *   sick_count: int,
     *   absent_count: int,
     *   pending_leave_requests_count: int,
     *   attendance_rate_pct: float
     * }
     */
    public function buildTodayAttendance(string $tenantId, ?string $branchId, string $tz): array
    {
        $today = now()->setTimezone($tz)->toDateString();

        $activeStaffCount = (int) DB::table('employees')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'ACTIVE')
            ->count();

        $scheduledShiftsCount = (int) DB::table('work_shifts')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('shift_date', $today)
            ->count();

        $statusCounts = DB::table('attendances')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('attendance_date', $today)
            ->groupBy('status')
            ->selectRaw('status, COUNT(*) as cnt')
            ->pluck('cnt', 'status')
            ->all();

        $presentCount = (int) ($statusCounts['PRESENT'] ?? 0);
        $lateCount = (int) ($statusCounts['LATE'] ?? 0);
        $halfDayCount = (int) ($statusCounts['HALF_DAY'] ?? 0);
        $leaveCount = (int) ($statusCounts['LEAVE'] ?? 0);
        $sickCount = (int) ($statusCounts['SICK'] ?? 0);
        $absentCount = (int) ($statusCounts['ABSENT'] ?? 0);

        $approvedLeavesToday = (int) DB::table('leave_requests')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'APPROVED')
            ->where('start_date', '<=', $today)
            ->where('end_date', '>=', $today)
            ->count();

        $onLeaveCount = max($leaveCount, $approvedLeavesToday);

        $pendingLeaveRequests = (int) DB::table('leave_requests')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'PENDING')
            ->count();

        $checkedIn = $presentCount + $lateCount + $halfDayCount;
        $denominator = $scheduledShiftsCount > 0 ? $scheduledShiftsCount : $activeStaffCount;
        $attendanceRate = $denominator > 0 ? min(100.0, round(($checkedIn / $denominator) * 100, 1)) : 0.0;

        return [
            'date' => $today,
            'active_staff_count' => $activeStaffCount,
            'scheduled_shifts_count' => $scheduledShiftsCount,
            'present_count' => $presentCount,
            'late_count' => $lateCount,
            'half_day_count' => $halfDayCount,
            'on_leave_count' => $onLeaveCount,
            'sick_count' => $sickCount,
            'absent_count' => $absentCount,
            'pending_leave_requests_count' => $pendingLeaveRequests,
            'attendance_rate_pct' => $attendanceRate,
        ];
    }

    /**
     * @return array{
     *   open_purchase_orders_count: int,
     *   open_purchase_orders_amount: float,
     *   inbound_transfers_count: int,
     *   outbound_transfers_count: int,
     *   active_opnames_count: int,
     *   recent_grn_7d_count: int,
     *   queue_items: list<array{
     *     id: string,
     *     type: 'PO'|'TRANSFER_IN'|'OPNAME',
     *     reference: string,
     *     subtitle: string,
     *     status: string,
     *     href: string
     *   }>
     * }
     */
    public function buildInboundQueue(string $tenantId, ?string $branchId): array
    {
        $poStats = DB::table('purchase_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['APPROVED', 'PARTIALLY_RECEIVED'])
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(total_amount), 0) as total_amount')
            ->first();

        $inboundTransfers = (int) DB::table('branch_transfers')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('destination_branch_id', $branchId))
            ->where('status', 'IN_TRANSIT')
            ->count();

        $outboundTransfers = (int) DB::table('branch_transfers')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('origin_branch_id', $branchId))
            ->where('status', 'IN_TRANSIT')
            ->count();

        $activeOpnames = (int) DB::table('stock_opnames')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['IN_PROGRESS', 'PENDING_APPROVAL'])
            ->count();

        $recentGrn7d = (int) DB::table('goods_received_notes')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('received_at', '>=', now()->subDays(7))
            ->count();

        $queueItems = [];

        $inTransitRows = DB::table('branch_transfers as bt')
            ->join('branches as orig', 'orig.id', '=', 'bt.origin_branch_id')
            ->where('bt.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('bt.destination_branch_id', $branchId))
            ->where('bt.status', 'IN_TRANSIT')
            ->orderByDesc('bt.dispatched_at')
            ->limit(2)
            ->select(['bt.id', 'bt.transfer_number', 'orig.name as origin_name', 'bt.status'])
            ->get();

        foreach ($inTransitRows as $row) {
            $queueItems[] = [
                'id' => 'tr-'.(string) $row->id,
                'type' => 'TRANSFER_IN',
                'reference' => (string) $row->transfer_number,
                'subtitle' => 'From '.(string) $row->origin_name,
                'status' => 'In Transit',
                'href' => '/inventory/transfers',
            ];
        }

        $openPoRows = DB::table('purchase_orders as po')
            ->leftJoin('suppliers as s', 's.id', '=', 'po.supplier_id')
            ->where('po.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('po.branch_id', $branchId))
            ->whereIn('po.status', ['APPROVED', 'PARTIALLY_RECEIVED'])
            ->orderBy('po.expected_delivery_date')
            ->limit(3)
            ->select(['po.id', 'po.po_number', 's.name as supplier_name', 'po.status'])
            ->get();

        foreach ($openPoRows as $row) {
            if (count($queueItems) >= 4) {
                break;
            }
            $queueItems[] = [
                'id' => 'po-'.(string) $row->id,
                'type' => 'PO',
                'reference' => (string) $row->po_number,
                'subtitle' => (string) ($row->supplier_name ?: 'Supplier delivery'),
                'status' => $row->status === 'PARTIALLY_RECEIVED' ? 'Partial' : 'Awaiting GRN',
                'href' => '/purchasing/orders',
            ];
        }

        if (count($queueItems) < 4 && $activeOpnames > 0) {
            $opnameRows = DB::table('stock_opnames')
                ->where('tenant_id', $tenantId)
                ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
                ->whereIn('status', ['IN_PROGRESS', 'PENDING_APPROVAL'])
                ->orderByDesc('started_at')
                ->limit(4 - count($queueItems))
                ->select(['id', 'opname_number', 'status'])
                ->get();

            foreach ($opnameRows as $row) {
                $queueItems[] = [
                    'id' => 'op-'.(string) $row->id,
                    'type' => 'OPNAME',
                    'reference' => (string) $row->opname_number,
                    'subtitle' => 'Stock opname count',
                    'status' => $row->status === 'PENDING_APPROVAL' ? 'Pending Approval' : 'In Progress',
                    'href' => '/inventory/opnames',
                ];
            }
        }

        return [
            'open_purchase_orders_count' => (int) ($poStats->cnt ?? 0),
            'open_purchase_orders_amount' => round((float) ($poStats->total_amount ?? 0), 2),
            'inbound_transfers_count' => $inboundTransfers,
            'outbound_transfers_count' => $outboundTransfers,
            'active_opnames_count' => $activeOpnames,
            'recent_grn_7d_count' => $recentGrn7d,
            'queue_items' => $queueItems,
        ];
    }

    /**
     * Reusable critical stock query shared between Branch Manager, Purchasing, and Warehouse views.
     *
     * @return list<array{
     *   product_id: string,
     *   sku: string,
     *   name: string,
     *   on_hand_qty: float,
     *   min_reorder_level: float
     * }>
     */
    public function buildCriticalStockItems(string $tenantId, ?string $branchId, int $limit = 10): array
    {
        return DB::table('branch_product_stocks as bps')
            ->join('products as p', 'p.id', '=', 'bps.product_id')
            ->where('bps.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('bps.branch_id', $branchId))
            ->whereRaw('bps.on_hand_qty <= bps.min_reorder_level')
            ->where('bps.min_reorder_level', '>', 0)
            ->orderByRaw('(bps.on_hand_qty - bps.min_reorder_level) ASC')
            ->limit($limit)
            ->select([
                'p.id as product_id',
                'p.sku',
                'p.name',
                'bps.on_hand_qty',
                'bps.min_reorder_level',
            ])
            ->get()
            ->map(static fn (object $r): array => [
                'product_id' => (string) $r->product_id,
                'sku' => (string) $r->sku,
                'name' => (string) $r->name,
                'on_hand_qty' => (float) $r->on_hand_qty,
                'min_reorder_level' => (float) $r->min_reorder_level,
            ])
            ->all();
    }
}
