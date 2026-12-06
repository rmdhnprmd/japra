<?php

declare(strict_types=1);

use App\Models\GoodsReceivedNote;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Role;
use App\Models\SupplierBill;
use App\Models\User;
use App\Services\Purchasing\PurchasingDocumentTraceService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Symfony\Component\Uid\Uuid;

function makeTraceUser(string $name, ?string $roleCode = null): User
{
    $user = new User;
    $user->id = Uuid::v7()->toRfc4122();
    $user->full_name = $name;

    if ($roleCode !== null) {
        $role = new Role;
        $role->id = Uuid::v7()->toRfc4122();
        $role->code = $roleCode;
        $role->base_built_in_code = $roleCode;
        $user->setRelation('roles', new Collection([$role]));
    }

    return $user;
}

function makeTracePo(
    string $status,
    float $totalAmount = 1000000.0,
    float $orderedQty = 10.0,
    float $receivedQty = 0.0,
    array $grns = [],
    array $bills = [],
): PurchaseOrder {
    $po = new PurchaseOrder;
    $po->id = Uuid::v7()->toRfc4122();
    $po->tenant_id = Uuid::v7()->toRfc4122();
    $po->po_number = 'PO-2026-001';
    $po->status = $status;
    $po->total_amount = $totalAmount;
    $po->created_at = Carbon::parse('2026-12-01T08:00:00Z');
    $po->approved_at = in_array($status, ['APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CLOSED'], true)
        ? Carbon::parse('2026-12-01T09:00:00Z')
        : null;

    $line = new PurchaseOrderLine;
    $line->id = Uuid::v7()->toRfc4122();
    $line->purchase_order_id = $po->id;
    $line->ordered_qty = $orderedQty;
    $line->received_qty = $receivedQty;

    $po->setRelation('creator', makeTraceUser('Budi Creator'));
    $po->setRelation('approver', $po->approved_at !== null ? makeTraceUser('Siti Approver') : null);
    $po->setRelation('lines', new Collection([$line]));
    $po->setRelation('grns', new Collection($grns));
    $po->setRelation('supplierBills', new Collection($bills));

    return $po;
}

function makeTraceGrn(string $poId, string $number, string $status = 'POSTED'): GoodsReceivedNote
{
    $grn = new GoodsReceivedNote;
    $grn->id = Uuid::v7()->toRfc4122();
    $grn->purchase_order_id = $poId;
    $grn->grn_number = $number;
    $grn->status = $status;
    $grn->received_at = Carbon::parse('2026-12-01T10:00:00Z');
    $grn->setRelation('receiver', makeTraceUser('Andi Warehouse'));
    $grn->setRelation('reverser', $status === 'REVERSED' ? makeTraceUser('Andi Warehouse') : null);
    $grn->setRelation('lines', new Collection);

    return $grn;
}

function makeTraceBill(
    ?string $poId,
    string $number,
    string $status,
    float $totalAmount,
    float $paidAmount = 0.0,
): SupplierBill {
    $bill = new SupplierBill;
    $bill->id = Uuid::v7()->toRfc4122();
    $bill->purchase_order_id = $poId;
    $bill->bill_number = $number;
    $bill->status = $status;
    $bill->total_amount = $totalAmount;
    $bill->paid_amount = $paidAmount;
    $bill->created_at = Carbon::parse('2026-12-01T11:00:00Z');
    $bill->approved_at = in_array($status, ['APPROVED', 'PARTIALLY_PAID', 'PAID'], true)
        ? Carbon::parse('2026-12-01T12:00:00Z')
        : null;
    $bill->paid_at = $paidAmount > 0 ? Carbon::parse('2026-12-01T13:00:00Z') : null;
    $bill->setRelation('creator', makeTraceUser('Dina AP'));
    $bill->setRelation('verifier', null);
    $bill->setRelation('approver', $bill->approved_at !== null ? makeTraceUser('Rudi Finance') : null);
    $bill->setRelation('payer', $bill->paid_at !== null ? makeTraceUser('Rudi Finance') : null);

    return $bill;
}

it('builds draft and approved PO traces with contextual next actions', function (): void {
    $service = new PurchasingDocumentTraceService;

    $draftPo = makeTracePo('DRAFT');
    $draftTrace = $service->forPurchaseOrder($draftPo);
    expect($draftTrace['flow_variant'])->toBe('standard');
    expect($draftTrace['steps'][0]['status'])->toBe('active');
    expect($draftTrace['steps'][1]['status'])->toBe('pending');
    expect($draftTrace['steps'][1]['next_action'])->toBeNull();

    $approvedPo = makeTracePo('APPROVED');
    $approvedTrace = $service->forPurchaseOrder($approvedPo);
    expect($approvedTrace['steps'][0]['status'])->toBe('completed');
    expect($approvedTrace['steps'][1]['status'])->toBe('pending');
    expect($approvedTrace['steps'][1]['next_action']['href'])->toBe('/purchasing/grn/create?po_id='.$approvedPo->id);
    expect($approvedTrace['steps'][2]['next_action']['href'])->toBe('/purchasing/bills/create?po_id='.$approvedPo->id);
});

it('handles reversed GRNs and partial receiving accurately', function (): void {
    $service = new PurchasingDocumentTraceService;

    $poWithReversed = makeTracePo('APPROVED', 1000000.0, 10.0, 0.0);
    $reversedGrn = makeTraceGrn($poWithReversed->id, 'GRN-001', 'REVERSED');
    $poWithReversed->setRelation('grns', new Collection([$reversedGrn]));

    $reversedTrace = $service->forPurchaseOrder($poWithReversed);
    expect($reversedTrace['steps'][1]['status'])->toBe('warning');
    expect($reversedTrace['steps'][1]['documents'])->toHaveCount(1);
    expect($reversedTrace['steps'][1]['next_action']['label'])->toBe('Record GRN');

    $partialPo = makeTracePo('PARTIALLY_RECEIVED', 1000000.0, 10.0, 4.0);
    $partialGrn = makeTraceGrn($partialPo->id, 'GRN-002', 'POSTED');
    $partialPo->setRelation('grns', new Collection([$partialGrn]));
    $partialGrn->setRelation('purchaseOrder', $partialPo);

    $grnTrace = $service->forGrn($partialGrn);
    expect($grnTrace['current_stage_key'])->toBe('grn');
    expect($grnTrace['steps'][1]['status'])->toBe('partial');
    expect($grnTrace['steps'][1]['is_current_stage'])->toBeTrue();
    expect($grnTrace['steps'][1]['documents'][0]['is_current'])->toBeTrue();
});

it('separates payable bills from in-progress bills and handles partial PO billing/payment', function (): void {
    $service = new PurchasingDocumentTraceService;

    // Partial PO (1,000,000) with one PAID partial bill (400,000) -> Bill is partial, Payment is partial (not completed!)
    $partialPo = makeTracePo('PARTIALLY_RECEIVED', 1000000.0, 10.0, 4.0);
    $grn = makeTraceGrn($partialPo->id, 'GRN-010', 'POSTED');
    $paidPartialBill = makeTraceBill($partialPo->id, 'BILL-010', 'PAID', 400000.0, 400000.0);
    $partialPo->setRelation('grns', new Collection([$grn]));
    $partialPo->setRelation('supplierBills', new Collection([$paidPartialBill]));

    $trace = $service->forPurchaseOrder($partialPo);
    expect($trace['steps'][2]['status'])->toBe('partial');
    expect($trace['steps'][3]['status'])->toBe('partial');

    // Adding a DRAFT bill alongside a PAID bill makes Stage 3 active, while Stage 4 ignores the draft amount
    $draftBill = makeTraceBill($partialPo->id, 'BILL-011', 'DRAFT', 600000.0, 0.0);
    $partialPo->setRelation('supplierBills', new Collection([$paidPartialBill, $draftBill]));
    $mixedTrace = $service->forPurchaseOrder($partialPo);
    expect($mixedTrace['steps'][2]['status'])->toBe('active');
    expect($mixedTrace['steps'][3]['status'])->toBe('partial');
});

it('marks all 4 stages completed when PO is received, fully billed, and fully paid', function (): void {
    $service = new PurchasingDocumentTraceService;

    $po = makeTracePo('RECEIVED', 1000000.0, 10.0, 10.0);
    $grn = makeTraceGrn($po->id, 'GRN-020', 'POSTED');
    $bill = makeTraceBill($po->id, 'BILL-020', 'PAID', 1000000.0, 1000000.0);
    $po->setRelation('grns', new Collection([$grn]));
    $po->setRelation('supplierBills', new Collection([$bill]));
    $bill->setRelation('purchaseOrder', $po);

    $trace = $service->forSupplierBill($bill);
    expect($trace['progress_percent'])->toBe(100);
    expect($trace['steps'][0]['status'])->toBe('completed');
    expect($trace['steps'][1]['status'])->toBe('completed');
    expect($trace['steps'][2]['status'])->toBe('completed');
    expect($trace['steps'][3]['status'])->toBe('completed');
});

it('builds a 2-stage standalone trace for supplier bills without a PO', function (): void {
    $service = new PurchasingDocumentTraceService;

    $standalone = makeTraceBill(null, 'BILL-DIRECT-1', 'PARTIALLY_PAID', 500000.0, 200000.0);
    $trace = $service->forSupplierBill($standalone);

    expect($trace['flow_variant'])->toBe('standalone');
    expect($trace['steps'])->toHaveCount(2);
    expect($trace['steps'][0]['key'])->toBe('bill');
    expect($trace['steps'][0]['status'])->toBe('completed');
    expect($trace['steps'][1]['key'])->toBe('payment');
    expect($trace['steps'][1]['status'])->toBe('partial');
    expect($trace['steps'][1]['next_action']['href'])->toBe('/finance/ap');
});

it('recognizes FULLY_RECEIVED PO status across all stages and preserves Create Bill CTA', function (): void {
    $service = new PurchasingDocumentTraceService;

    // FULLY_RECEIVED PO with no bills yet -> PO & GRN completed (50%), Create Bill CTA offered
    $poAwaitingBill = makeTracePo('FULLY_RECEIVED', 1000000.0, 10.0, 10.0);
    $grnA = makeTraceGrn($poAwaitingBill->id, 'GRN-030', 'POSTED');
    $poAwaitingBill->setRelation('grns', new Collection([$grnA]));

    $traceAwaiting = $service->forPurchaseOrder($poAwaitingBill);
    expect($traceAwaiting['progress_percent'])->toBe(50);
    expect($traceAwaiting['steps'][0]['status'])->toBe('completed');
    expect($traceAwaiting['steps'][0]['status_label'])->toBe('Fully Received');
    expect($traceAwaiting['steps'][1]['status'])->toBe('completed');
    expect($traceAwaiting['steps'][2]['next_action']['label'])->toBe('Create Bill');

    // FULLY_RECEIVED PO with PAID full bill -> 100% completed across all 4 stages
    $poPaid = makeTracePo('FULLY_RECEIVED', 1000000.0, 10.0, 10.0);
    $grnB = makeTraceGrn($poPaid->id, 'GRN-031', 'POSTED');
    $billB = makeTraceBill($poPaid->id, 'BILL-031', 'PAID', 1000000.0, 1000000.0);
    $poPaid->setRelation('grns', new Collection([$grnB]));
    $poPaid->setRelation('supplierBills', new Collection([$billB]));
    $billB->setRelation('purchaseOrder', $poPaid);

    $tracePaid = $service->forSupplierBill($billB);
    expect($tracePaid['progress_percent'])->toBe(100);
    expect($tracePaid['steps'][0]['status'])->toBe('completed');
    expect($tracePaid['steps'][1]['status'])->toBe('completed');
    expect($tracePaid['steps'][2]['status'])->toBe('completed');
    expect($tracePaid['steps'][3]['status'])->toBe('completed');
});

it('gates Document Trace next_action CTAs by actor RBAC permissions', function (): void {
    $service = new PurchasingDocumentTraceService;

    $po = makeTracePo('PARTIALLY_RECEIVED', 1000000.0, 10.0, 4.0);
    $grn = makeTraceGrn($po->id, 'GRN-040', 'POSTED');
    $approvedBill = makeTraceBill($po->id, 'BILL-040', 'APPROVED', 400000.0, 0.0);
    $po->setRelation('grns', new Collection([$grn]));
    $po->setRelation('supplierBills', new Collection([$approvedBill]));
    $grn->setRelation('purchaseOrder', $po);

    $warehouse = makeTraceUser('Andi Warehouse', 'WAREHOUSE_STAFF');
    $warehouseTrace = $service->forGrn($grn, $warehouse);
    expect($warehouseTrace['steps'][1]['next_action']['label'])->toBe('Receive Remaining');
    expect($warehouseTrace['steps'][2]['next_action'])->toBeNull();
    expect($warehouseTrace['steps'][3]['next_action'])->toBeNull();

    $purchasing = makeTraceUser('Sari Purchasing', 'PURCHASING');
    $purchasingTrace = $service->forPurchaseOrder($po, $purchasing);
    expect($purchasingTrace['steps'][1]['next_action'])->toBeNull();
    expect($purchasingTrace['steps'][2]['next_action']['label'])->toBe('Add Supplier Bill');
    expect($purchasingTrace['steps'][3]['next_action'])->toBeNull();

    $accountant = makeTraceUser('Rudi Accountant', 'ACCOUNTANT');
    $accountantTrace = $service->forPurchaseOrder($po, $accountant);
    expect($accountantTrace['steps'][1]['next_action'])->toBeNull();
    expect($accountantTrace['steps'][2]['next_action'])->toBeNull();
    expect($accountantTrace['steps'][3]['next_action']['label'])->toBe('Open AP Settlement');
});

it('switches supplier bill pills and payment focus when forFinanceApView is enabled without breaking defaults', function (): void {
    $service = new PurchasingDocumentTraceService;

    $po = makeTracePo('FULLY_RECEIVED', 1000000.0, 10.0, 10.0);
    $grn = makeTraceGrn($po->id, 'GRN-050', 'POSTED');
    $bill = makeTraceBill($po->id, 'BILL-050', 'APPROVED', 1000000.0, 0.0);
    $po->setRelation('grns', new Collection([$grn]));
    $po->setRelation('supplierBills', new Collection([$bill]));
    $bill->setRelation('purchaseOrder', $po);

    $accountant = makeTraceUser('Rudi Accountant', 'ACCOUNTANT');

    // Default Purchasing view unchanged
    $purchasingView = $service->forSupplierBill($bill, $accountant);
    expect($purchasingView['current_stage_key'])->toBe('bill');
    expect($purchasingView['steps'][2]['is_current_stage'])->toBeTrue();
    expect($purchasingView['steps'][2]['documents'][0]['href'])->toBe('/purchasing/bills/'.$bill->id);
    expect($purchasingView['steps'][3]['is_current_stage'])->toBeFalse();
    expect($purchasingView['steps'][3]['next_action']['href'])->toBe('/finance/ap');

    // Finance AP detail view highlights payment stage and points bill pill to /finance/ap/{id}
    $apView = $service->forSupplierBill($bill, $accountant, forFinanceApView: true);
    expect($apView['current_stage_key'])->toBe('payment');
    expect($apView['steps'][2]['is_current_stage'])->toBeFalse();
    expect($apView['steps'][2]['documents'][0]['href'])->toBe('/finance/ap/'.$bill->id);
    expect($apView['steps'][3]['is_current_stage'])->toBeTrue();
    expect($apView['steps'][3]['next_action'])->toBeNull();
});
