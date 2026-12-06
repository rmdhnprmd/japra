<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\GoodsReceivedNoteLine;
use App\Models\PurchaseOrder;
use App\Models\SupplierBill;
use App\Models\User;
use App\Services\Rbac\BranchRoleDirectoryService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Evaluates AP 4-Path SoD Matrix (PRD 05 §6.7.2 & PRD 10 §B.2) and 3-Way Match precision (PO vs GRN vs Bill).
 */
final class ApSodRoutingService
{
    /**
     * Supplier bill statuses that have already passed 3-way match verification and consume PO GRN capacity.
     *
     * @var list<string>
     */
    private const COMMITTED_BILL_STATUSES = [
        'VERIFIED',
        'APPROVED',
        'PARTIALLY_PAID',
        'PAID',
    ];

    public function __construct(
        private readonly BranchRoleDirectoryService $roleDirectory,
    ) {}

    /**
     * Precomputes branch role counts, PO-level GRN aggregates, and committed PO bill aggregates
     * for a batch of bills so AP index evaluation runs in constant SQL query count (no N+1 per bill).
     *
     * @param  Collection<int, SupplierBill>  $bills
     * @return array{
     *   branch_role_counts: array<string, array{ACCOUNTANT: int, PURCHASING: int}>,
     *   grn_totals_by_po: array<string, array{qty: float, subtotal: float}>,
     *   billed_totals_by_po: array<string, array{qty: float, subtotal: float}>,
     *   billed_by_bill: array<string, array{qty: float, subtotal: float}>
     * }
     */
    public function buildBatchContext(string $tenantId, Collection $bills): array
    {
        $branchIds = $bills->pluck('branch_id')->filter()->unique()->values()->all();
        $branchRoleCounts = [];
        foreach ($branchIds as $branchId) {
            $branchRoleCounts[(string) $branchId] = [
                'ACCOUNTANT' => 0,
                'PURCHASING' => 0,
            ];
        }

        if ($branchIds !== []) {
            $roleRows = DB::table('users')
                ->join('role_user', 'role_user.user_id', '=', 'users.id')
                ->join('roles', 'roles.id', '=', 'role_user.role_id')
                ->where('users.tenant_id', $tenantId)
                ->whereIn('users.branch_id', $branchIds)
                ->where('users.status', 'ACTIVE')
                ->whereIn('roles.code', ['ACCOUNTANT', 'PURCHASING'])
                ->groupBy('users.branch_id', 'roles.code')
                ->selectRaw('users.branch_id, roles.code, COUNT(DISTINCT users.id) as active_count')
                ->get();

            foreach ($roleRows as $row) {
                $bId = (string) $row->branch_id;
                $roleCode = strtoupper((string) $row->code);
                if (isset($branchRoleCounts[$bId][$roleCode])) {
                    $branchRoleCounts[$bId][$roleCode] = (int) $row->active_count;
                }
            }
        }

        $poIds = $bills->pluck('purchase_order_id')->filter()->unique()->values()->all();
        $grnTotalsByPo = [];
        $billedTotalsByPo = [];
        $billedByBill = [];
        foreach ($poIds as $poId) {
            $grnTotalsByPo[(string) $poId] = ['qty' => 0.0, 'subtotal' => 0.0];
            $billedTotalsByPo[(string) $poId] = ['qty' => 0.0, 'subtotal' => 0.0];
        }

        if ($poIds !== []) {
            $grnRows = GoodsReceivedNoteLine::query()
                ->join('goods_received_notes as grn', 'grn.id', '=', 'goods_received_note_lines.goods_received_note_id')
                ->where('goods_received_note_lines.tenant_id', $tenantId)
                ->whereIn('grn.purchase_order_id', $poIds)
                ->where('grn.status', 'POSTED')
                ->groupBy('grn.purchase_order_id')
                ->selectRaw('grn.purchase_order_id, COALESCE(SUM(goods_received_note_lines.received_qty), 0) as total_qty, COALESCE(SUM(goods_received_note_lines.line_total), 0) as total_subtotal')
                ->get();

            foreach ($grnRows as $row) {
                $grnTotalsByPo[(string) $row->purchase_order_id] = [
                    'qty' => (float) $row->total_qty,
                    'subtotal' => round((float) $row->total_subtotal, 4),
                ];
            }

            $billedRows = DB::table('supplier_bill_lines as sbl')
                ->join('supplier_bills as sb', 'sb.id', '=', 'sbl.supplier_bill_id')
                ->where('sbl.tenant_id', $tenantId)
                ->where('sb.tenant_id', $tenantId)
                ->whereIn('sb.purchase_order_id', $poIds)
                ->whereIn('sb.status', self::COMMITTED_BILL_STATUSES)
                ->groupBy('sb.purchase_order_id', 'sb.id')
                ->selectRaw('sb.purchase_order_id, sb.id as supplier_bill_id, COALESCE(SUM(sbl.qty), 0) as total_qty, COALESCE(SUM(ROUND(sbl.qty * sbl.unit_price, 4)), 0) as total_subtotal')
                ->get();

            foreach ($billedRows as $row) {
                $poId = (string) $row->purchase_order_id;
                $billId = (string) $row->supplier_bill_id;
                $qty = (float) $row->total_qty;
                $subtotal = round((float) $row->total_subtotal, 4);

                $billedByBill[$billId] = [
                    'qty' => $qty,
                    'subtotal' => $subtotal,
                ];
                $billedTotalsByPo[$poId]['qty'] += $qty;
                $billedTotalsByPo[$poId]['subtotal'] = round($billedTotalsByPo[$poId]['subtotal'] + $subtotal, 4);
            }
        }

        return [
            'branch_role_counts' => $branchRoleCounts,
            'grn_totals_by_po' => $grnTotalsByPo,
            'billed_totals_by_po' => $billedTotalsByPo,
            'billed_by_bill' => $billedByBill,
        ];
    }

    /**
     * @param  ?array{
     *   branch_role_counts: array<string, array{ACCOUNTANT: int, PURCHASING: int}>,
     *   grn_totals_by_po: array<string, array{qty: float, subtotal: float}>
     * }  $batchContext
     * @return array{
     *   path_code: string,
     *   maker_is_accountant: bool,
     *   maker_is_bm: bool,
     *   accountants_in_branch: int,
     *   purchasing_in_branch: int
     * }
     */
    public function resolvePath(string $tenantId, SupplierBill $bill, ?array $batchContext = null): array
    {
        if ($bill->created_by === null) {
            $maker = null;
        } elseif ($bill->relationLoaded('creator') && ($bill->creator === null || $bill->creator->relationLoaded('roles'))) {
            $maker = $bill->creator;
        } else {
            $maker = User::query()->with('roles')->find($bill->created_by);
        }

        $makerRoles = $maker?->roleCodes() ?? [];
        $makerIsAccountant = in_array('ACCOUNTANT', $makerRoles, true);
        $makerIsBm = in_array('BRANCH_MANAGER', $makerRoles, true) && ! in_array('PURCHASING', $makerRoles, true);

        if ($batchContext !== null && isset($batchContext['branch_role_counts'][$bill->branch_id])) {
            $accountants = $batchContext['branch_role_counts'][$bill->branch_id]['ACCOUNTANT'];
            $purchasing = $batchContext['branch_role_counts'][$bill->branch_id]['PURCHASING'];
        } else {
            $accountants = $this->roleDirectory->countActiveRoleInBranch($tenantId, $bill->branch_id, 'ACCOUNTANT');
            $purchasing = $this->roleDirectory->countActiveRoleInBranch($tenantId, $bill->branch_id, 'PURCHASING');
        }

        if ($makerIsBm && $accountants === 0 && $purchasing === 0) {
            $path = 'PATH_4_SOLO_BM';
        } elseif ($makerIsAccountant) {
            $path = 'PATH_2_MANUAL_ACCOUNTANT';
        } elseif ($accountants === 0) {
            $path = 'PATH_3_NO_ACCOUNTANT';
        } else {
            $path = 'PATH_1_STANDARD';
        }

        return [
            'path_code' => $path,
            'maker_is_accountant' => $makerIsAccountant,
            'maker_is_bm' => $makerIsBm,
            'accountants_in_branch' => $accountants,
            'purchasing_in_branch' => $purchasing,
        ];
    }

    /**
     * @param  ?array{
     *   branch_role_counts: array<string, array{ACCOUNTANT: int, PURCHASING: int}>,
     *   grn_totals_by_po: array<string, array{qty: float, subtotal: float}>,
     *   billed_totals_by_po?: array<string, array{qty: float, subtotal: float}>,
     *   billed_by_bill?: array<string, array{qty: float, subtotal: float}>
     * }  $batchContext
     * @return array{
     *   matched: bool,
     *   is_po_linked: bool,
     *   po_subtotal: float,
     *   grn_received_subtotal: float,
     *   bill_subtotal: float,
     *   bill_tax: float,
     *   mismatch_reason: ?string
     * }
     */
    public function evaluateThreeWayMatch(SupplierBill $bill, ?array $batchContext = null): array
    {
        $bill->loadMissing('lines');
        $billSubtotal = 0.0;
        $billQty = 0.0;
        foreach ($bill->lines as $line) {
            $billSubtotal += round((float) $line->qty * (float) $line->unit_price, 4);
            $billQty += (float) $line->qty;
        }
        $billSubtotal = round($billSubtotal, 4);
        $billTotal = round((float) $bill->total_amount, 4);
        $billTax = max(0.0, round($billTotal - $billSubtotal, 4));
        if ($billSubtotal > $billTotal) {
            $billSubtotal = $billTotal;
            $billTax = 0.0;
        }

        if ($bill->purchase_order_id === null) {
            return [
                'matched' => true,
                'is_po_linked' => false,
                'po_subtotal' => 0.0,
                'grn_received_subtotal' => 0.0,
                'bill_subtotal' => $billSubtotal,
                'bill_tax' => $billTax,
                'mismatch_reason' => null,
            ];
        }

        if (
            $bill->relationLoaded('purchaseOrder')
            && (
                $bill->purchaseOrder === null
                || ($bill->purchaseOrder->tenant_id === $bill->tenant_id && $bill->purchaseOrder->relationLoaded('lines'))
            )
        ) {
            $po = $bill->purchaseOrder;
        } else {
            $po = PurchaseOrder::query()
                ->with('lines')
                ->where('tenant_id', $bill->tenant_id)
                ->find($bill->purchase_order_id);
        }

        if (! $po instanceof PurchaseOrder) {
            return [
                'matched' => false,
                'is_po_linked' => true,
                'po_subtotal' => 0.0,
                'grn_received_subtotal' => 0.0,
                'bill_subtotal' => $billSubtotal,
                'bill_tax' => $billTax,
                'mismatch_reason' => 'Linked Purchase Order could not be found.',
            ];
        }

        $poSubtotal = 0.0;
        foreach ($po->lines as $poLine) {
            $poSubtotal += round((float) $poLine->ordered_qty * (float) $poLine->unit_price, 4);
        }

        if ($batchContext !== null && array_key_exists('grn_totals_by_po', $batchContext)) {
            $grnTotals = $batchContext['grn_totals_by_po'][$po->id] ?? ['qty' => 0.0, 'subtotal' => 0.0];
            $grnQty = $grnTotals['qty'];
            $grnSubtotal = $grnTotals['subtotal'];
        } else {
            $grnLines = GoodsReceivedNoteLine::query()
                ->join('goods_received_notes as grn', 'grn.id', '=', 'goods_received_note_lines.goods_received_note_id')
                ->where('goods_received_note_lines.tenant_id', $bill->tenant_id)
                ->where('grn.purchase_order_id', $po->id)
                ->where('grn.status', 'POSTED')
                ->select(['goods_received_note_lines.received_qty', 'goods_received_note_lines.line_total'])
                ->get();

            $grnQty = 0.0;
            $grnSubtotal = 0.0;
            foreach ($grnLines as $grnLine) {
                $grnQty += (float) $grnLine->received_qty;
                $grnSubtotal += (float) $grnLine->line_total;
            }
            $grnSubtotal = round($grnSubtotal, 4);
        }

        if ($grnQty <= 0.0) {
            return [
                'matched' => false,
                'is_po_linked' => true,
                'po_subtotal' => round($poSubtotal, 4),
                'grn_received_subtotal' => 0.0,
                'bill_subtotal' => $billSubtotal,
                'bill_tax' => $billTax,
                'mismatch_reason' => "No Goods Received Note (GRN) has been posted yet for PO {$po->po_number}.",
            ];
        }

        if ($batchContext !== null && array_key_exists('billed_totals_by_po', $batchContext)) {
            $poBilled = $batchContext['billed_totals_by_po'][$po->id] ?? ['qty' => 0.0, 'subtotal' => 0.0];
            $selfBilled = $batchContext['billed_by_bill'][$bill->id] ?? ['qty' => 0.0, 'subtotal' => 0.0];
            $previouslyBilledQty = max(0.0, round($poBilled['qty'] - $selfBilled['qty'], 4));
            $previouslyBilledSubtotal = max(0.0, round($poBilled['subtotal'] - $selfBilled['subtotal'], 4));
        } else {
            $otherBilled = DB::table('supplier_bill_lines as sbl')
                ->join('supplier_bills as sb', 'sb.id', '=', 'sbl.supplier_bill_id')
                ->where('sbl.tenant_id', $bill->tenant_id)
                ->where('sb.tenant_id', $bill->tenant_id)
                ->where('sb.purchase_order_id', $po->id)
                ->where('sb.id', '!=', $bill->id)
                ->whereIn('sb.status', self::COMMITTED_BILL_STATUSES)
                ->selectRaw('COALESCE(SUM(sbl.qty), 0) as total_qty, COALESCE(SUM(ROUND(sbl.qty * sbl.unit_price, 4)), 0) as total_subtotal')
                ->first();

            $previouslyBilledQty = $otherBilled !== null ? round((float) $otherBilled->total_qty, 4) : 0.0;
            $previouslyBilledSubtotal = $otherBilled !== null ? round((float) $otherBilled->total_subtotal, 4) : 0.0;
        }

        $availableGrnQty = max(0.0, round($grnQty - $previouslyBilledQty, 4));
        $availableGrnSubtotal = max(0.0, round($grnSubtotal - $previouslyBilledSubtotal, 4));

        if ($billQty > ($availableGrnQty + 0.0001) || $billSubtotal > ($availableGrnSubtotal + 1.0)) {
            return [
                'matched' => false,
                'is_po_linked' => true,
                'po_subtotal' => round($poSubtotal, 4),
                'grn_received_subtotal' => $grnSubtotal,
                'bill_subtotal' => $billSubtotal,
                'bill_tax' => $billTax,
                'mismatch_reason' => $previouslyBilledQty > 0.0 || $previouslyBilledSubtotal > 0.0
                    ? sprintf(
                        '3-Way Match mismatch: billed qty/subtotal (%.2f / Rp %s) exceeds remaining unbilled GRN capacity (%.2f / Rp %s of %.2f / Rp %s received; %.2f / Rp %s already billed).',
                        $billQty,
                        number_format($billSubtotal, 0, ',', '.'),
                        $availableGrnQty,
                        number_format($availableGrnSubtotal, 0, ',', '.'),
                        $grnQty,
                        number_format($grnSubtotal, 0, ',', '.'),
                        $previouslyBilledQty,
                        number_format($previouslyBilledSubtotal, 0, ',', '.'),
                    )
                    : sprintf(
                        '3-Way Match mismatch: billed qty/subtotal (%.2f / Rp %s) exceeds physical GRN received (%.2f / Rp %s).',
                        $billQty,
                        number_format($billSubtotal, 0, ',', '.'),
                        $grnQty,
                        number_format($grnSubtotal, 0, ',', '.'),
                    ),
            ];
        }

        return [
            'matched' => true,
            'is_po_linked' => true,
            'po_subtotal' => round($poSubtotal, 4),
            'grn_received_subtotal' => $grnSubtotal,
            'bill_subtotal' => $billSubtotal,
            'bill_tax' => $billTax,
            'mismatch_reason' => null,
        ];
    }
}
