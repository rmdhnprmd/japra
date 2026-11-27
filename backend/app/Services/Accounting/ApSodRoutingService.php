<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\GoodsReceivedNoteLine;
use App\Models\PurchaseOrder;
use App\Models\SupplierBill;
use App\Models\User;
use App\Services\Rbac\BranchRoleDirectoryService;

/**
 * Evaluates AP 4-Path SoD Matrix (PRD 05 §6.7.2 & PRD 10 §B.2) and 3-Way Match precision (PO vs GRN vs Bill).
 */
final class ApSodRoutingService
{
    public function __construct(
        private readonly BranchRoleDirectoryService $roleDirectory,
    ) {}

    /**
     * @return array{
     *   path_code: string,
     *   maker_is_accountant: bool,
     *   maker_is_bm: bool,
     *   accountants_in_branch: int,
     *   purchasing_in_branch: int
     * }
     */
    public function resolvePath(string $tenantId, SupplierBill $bill): array
    {
        $maker = User::query()->with('roles')->find($bill->created_by);
        $makerRoles = $maker?->roleCodes() ?? [];
        $makerIsAccountant = in_array('ACCOUNTANT', $makerRoles, true);
        $makerIsBm = in_array('BRANCH_MANAGER', $makerRoles, true) && ! in_array('PURCHASING', $makerRoles, true);

        $accountants = $this->roleDirectory->countActiveRoleInBranch($tenantId, $bill->branch_id, 'ACCOUNTANT');
        $purchasing = $this->roleDirectory->countActiveRoleInBranch($tenantId, $bill->branch_id, 'PURCHASING');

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
    public function evaluateThreeWayMatch(SupplierBill $bill): array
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

        $po = PurchaseOrder::query()
            ->with('lines')
            ->where('tenant_id', $bill->tenant_id)
            ->find($bill->purchase_order_id);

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

        if ($billQty > ($grnQty + 0.0001) || $billSubtotal > ($grnSubtotal + 1.0)) {
            return [
                'matched' => false,
                'is_po_linked' => true,
                'po_subtotal' => round($poSubtotal, 4),
                'grn_received_subtotal' => $grnSubtotal,
                'bill_subtotal' => $billSubtotal,
                'bill_tax' => $billTax,
                'mismatch_reason' => sprintf(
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

