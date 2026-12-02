<?php

declare(strict_types=1);

use App\Models\CreditNote;
use App\Models\CreditNoteLine;
use App\Models\DeliveryOrder;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\SalesQuotation;
use App\Models\User;
use App\Services\Sales\SalesDocumentTraceService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Symfony\Component\Uid\Uuid;

function makeSalesTraceUser(string $name, ?string $roleCode = null): User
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

function makeSalesTraceQuotation(string $status = 'SENT', ?SalesOrder $convertedSo = null): SalesQuotation
{
    $sq = new SalesQuotation;
    $sq->id = Uuid::v7()->toRfc4122();
    $sq->tenant_id = Uuid::v7()->toRfc4122();
    $sq->quotation_number = 'SQ-2026-001';
    $sq->status = $status;
    $sq->total_amount = 5000000.0;
    $sq->converted_sales_order_id = $convertedSo?->id;
    $sq->created_at = Carbon::parse('2026-12-01T08:00:00Z');
    $sq->sent_at = $status !== 'DRAFT' ? Carbon::parse('2026-12-01T08:30:00Z') : null;
    $sq->setRelation('creator', makeSalesTraceUser('Siti Sales', 'SALES_STAFF'));
    $sq->setRelation('convertedSalesOrder', $convertedSo);

    return $sq;
}

function makeSalesTraceOrder(
    string $status,
    float $totalAmount = 5000000.0,
    float $orderedQty = 10.0,
    float $deliveredQty = 0.0,
    array $dos = [],
    array $invoices = [],
    ?SalesQuotation $quotation = null,
): SalesOrder {
    $so = new SalesOrder;
    $so->id = Uuid::v7()->toRfc4122();
    $so->tenant_id = Uuid::v7()->toRfc4122();
    $so->so_number = 'SO-2026-001';
    $so->status = $status;
    $so->total_amount = $totalAmount;
    $so->sales_quotation_id = $quotation?->id;
    $so->created_at = Carbon::parse('2026-12-01T09:00:00Z');
    $so->confirmed_at = in_array($status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID'], true)
        ? Carbon::parse('2026-12-01T09:30:00Z')
        : null;

    $line = new SalesOrderLine;
    $line->id = Uuid::v7()->toRfc4122();
    $line->sales_order_id = $so->id;
    $line->ordered_qty = $orderedQty;
    $line->delivered_qty = $deliveredQty;

    $so->setRelation('creator', makeSalesTraceUser('Siti Sales', 'SALES_STAFF'));
    $so->setRelation('approver', $so->confirmed_at !== null ? makeSalesTraceUser('Budi BM', 'BRANCH_MANAGER') : null);
    $so->setRelation('salesQuotation', $quotation);
    $so->setRelation('lines', new Collection([$line]));
    $so->setRelation('deliveryOrders', new Collection($dos));
    $so->setRelation('salesInvoices', new Collection($invoices));

    return $so;
}

function makeSalesTraceDo(string $soId, string $number, string $status = 'DISPATCHED'): DeliveryOrder
{
    $do = new DeliveryOrder;
    $do->id = Uuid::v7()->toRfc4122();
    $do->sales_order_id = $soId;
    $do->do_number = $number;
    $do->status = $status;
    $do->dispatched_at = Carbon::parse('2026-12-01T10:30:00Z');
    $do->setRelation('dispatcher', makeSalesTraceUser('Andi Warehouse', 'WAREHOUSE_STAFF'));
    $do->setRelation('lines', new Collection);

    return $do;
}

function makeSalesTraceInvoice(
    ?string $soId,
    string $number,
    string $status,
    float $totalAmount,
    float $paidAmount = 0.0,
    float $creditedAmount = 0.0,
    array $creditNotes = [],
): SalesInvoice {
    $inv = new SalesInvoice;
    $inv->id = Uuid::v7()->toRfc4122();
    $inv->tenant_id = Uuid::v7()->toRfc4122();
    $inv->sales_order_id = $soId;
    $inv->invoice_number = $number;
    $inv->status = $status;
    $inv->total_amount = $totalAmount;
    $inv->paid_amount = $paidAmount;
    $inv->credited_amount = $creditedAmount;
    $inv->created_at = Carbon::parse('2026-12-01T11:00:00Z');
    $inv->ar_verified_at = $paidAmount > 0 ? Carbon::parse('2026-12-01T13:00:00Z') : null;
    $inv->setRelation('creator', makeSalesTraceUser('Dina Accountant', 'ACCOUNTANT'));
    $inv->setRelation('verifier', $paidAmount > 0 ? makeSalesTraceUser('Rudi Accountant', 'ACCOUNTANT') : null);
    $inv->setRelation('creditNotes', new Collection($creditNotes));

    return $inv;
}

function makeSalesTraceCreditNote(
    SalesInvoice $sourceInvoice,
    string $status,
    string $returnCondition = 'AVAILABLE',
    bool $returnReceived = false,
): CreditNote {
    $cn = new CreditNote;
    $cn->id = Uuid::v7()->toRfc4122();
    $cn->tenant_id = $sourceInvoice->tenant_id;
    $cn->sales_invoice_id = $sourceInvoice->id;
    $cn->cn_number = 'CN-2026-001';
    $cn->status = $status;
    $cn->total_amount = 500000.0;
    $cn->created_at = Carbon::parse('2026-12-02T09:00:00Z');
    $cn->return_received_at = $returnReceived ? Carbon::parse('2026-12-02T10:00:00Z') : null;
    $cn->posted_at = $status === 'POSTED' ? Carbon::parse('2026-12-02T11:00:00Z') : null;

    $line = new CreditNoteLine;
    $line->id = Uuid::v7()->toRfc4122();
    $line->credit_note_id = $cn->id;
    $line->return_condition = $returnCondition;
    $line->qty = 2.0;

    $cn->setRelation('salesInvoice', $sourceInvoice);
    $cn->setRelation('creator', makeSalesTraceUser('Siti Sales', 'SALES_STAFF'));
    $cn->setRelation('approver', in_array($status, ['APPROVED', 'POSTED'], true) ? makeSalesTraceUser('Budi BM', 'BRANCH_MANAGER') : null);
    $cn->setRelation('returnReceiver', $returnReceived ? makeSalesTraceUser('Andi Warehouse', 'WAREHOUSE_STAFF') : null);
    $cn->setRelation('poster', $status === 'POSTED' ? makeSalesTraceUser('Dina Accountant', 'ACCOUNTANT') : null);
    $cn->setRelation('lines', new Collection([$line]));

    return $cn;
}

it('builds standalone and converted quotation traces', function (): void {
    $service = new SalesDocumentTraceService;

    $standaloneSq = makeSalesTraceQuotation('SENT');
    $standaloneTrace = $service->forQuotation($standaloneSq);

    expect($standaloneTrace['flow_key'])->toBe('sales_o2c');
    expect($standaloneTrace['flow_variant'])->toBe('standard');
    expect($standaloneTrace['current_stage_key'])->toBe('quotation');
    expect(count($standaloneTrace['steps']))->toBe(5);
    expect(array_column($standaloneTrace['steps'], 'key'))->toBe(['quotation', 'so', 'delivery', 'invoice', 'ar_settlement']);
    expect($standaloneTrace['steps'][0]['status'])->toBe('active');
    expect($standaloneTrace['steps'][1]['status'])->toBe('pending');

    $so = makeSalesTraceOrder('CONFIRMED');
    $convertedSq = makeSalesTraceQuotation('ACCEPTED', $so);
    $so->sales_quotation_id = $convertedSq->id;
    $so->setRelation('salesQuotation', $convertedSq);

    $convertedTrace = $service->forQuotation($convertedSq);
    expect($convertedTrace['flow_variant'])->toBe('standard');
    expect($convertedTrace['current_stage_key'])->toBe('quotation');
    expect(count($convertedTrace['steps']))->toBe(5);
    expect(array_column($convertedTrace['steps'], 'key'))->toBe(['quotation', 'so', 'delivery', 'invoice', 'ar_settlement']);
    expect($convertedTrace['steps'][0]['status'])->toBe('completed');
    expect($convertedTrace['steps'][0]['status_label'])->toBe('Converted');
    expect($convertedTrace['steps'][1]['status'])->toBe('completed');
});

it('builds O2C trace with RBAC-gated next actions and bidirectional credit note pills', function (): void {
    $service = new SalesDocumentTraceService;

    $confirmedSo = makeSalesTraceOrder('CONFIRMED');
    $warehouseActor = makeSalesTraceUser('Andi Warehouse', 'WAREHOUSE_STAFF');
    $warehouseTrace = $service->forSalesOrder($confirmedSo, $warehouseActor);

    expect($warehouseTrace['steps'][1]['key'])->toBe('delivery');
    expect($warehouseTrace['steps'][1]['next_action']['href'])->toContain('/inventory/movements/delivery-orders/create?so_id=');
    expect($warehouseTrace['steps'][2]['next_action'])->toBeNull();

    $dummyInv = makeSalesTraceInvoice($confirmedSo->id, 'INV-2026-001', 'PARTIALLY_PAID', 5000000.0, 2000000.0, 500000.0);
    $cn = makeSalesTraceCreditNote($dummyInv, 'POSTED', 'PRICE_ADJUSTMENT');
    $dummyInv->setRelation('creditNotes', new Collection([$cn]));

    $do = makeSalesTraceDo($confirmedSo->id, 'DO-2026-001');
    $fullSo = makeSalesTraceOrder('DELIVERED', 5000000.0, 10.0, 10.0, [$do], [$dummyInv]);

    $fullTrace = $service->forSalesOrder($fullSo);
    expect($fullTrace['steps'][1]['status'])->toBe('completed');
    expect($fullTrace['steps'][1]['documents'][0]['href'])->toBe('/inventory/movements');
    expect($fullTrace['steps'][2]['status'])->toBe('completed');
    expect($fullTrace['steps'][3]['status'])->toBe('partial');
    expect($fullTrace['steps'][3]['documents'][0]['number'])->toBe('CN-2026-001');
    expect($fullTrace['steps'][3]['documents'][0]['href'])->toBe('/sales/credit-notes/'.$cn->id);
});

it('builds standalone sales invoice trace', function (): void {
    $service = new SalesDocumentTraceService;
    $inv = makeSalesTraceInvoice(null, 'INV-DIRECT-001', 'ISSUED', 1500000.0, 0.0);

    $trace = $service->forSalesInvoice($inv);
    expect($trace['flow_key'])->toBe('sales_o2c');
    expect($trace['flow_variant'])->toBe('standalone');
    expect($trace['current_stage_key'])->toBe('invoice');
    expect(array_column($trace['steps'], 'key'))->toBe(['invoice', 'ar_settlement']);
    expect($trace['steps'][0]['status'])->toBe('completed');
    expect($trace['steps'][1]['status'])->toBe('pending');
});

it('builds 4-step physical return credit note trace keyed off return_received_at and 3-step price adjustment trace', function (): void {
    $service = new SalesDocumentTraceService;
    $inv = makeSalesTraceInvoice(null, 'INV-2026-009', 'ISSUED', 2000000.0);

    // Physical return APPROVED, not yet received by Warehouse
    $cnAwaitingWarehouse = makeSalesTraceCreditNote($inv, 'APPROVED', 'AVAILABLE', false);
    $trace1 = $service->forCreditNote($cnAwaitingWarehouse);
    expect($trace1['flow_key'])->toBe('sales_credit_note');
    expect($trace1['flow_variant'])->toBe('standard');
    expect(array_column($trace1['steps'], 'key'))->toBe(['source_invoice', 'cn_approval', 'return_receipt', 'cn_posting']);
    expect($trace1['current_stage_key'])->toBe('return_receipt');
    expect($trace1['steps'][2]['status'])->toBe('active');
    expect($trace1['steps'][3]['status'])->toBe('pending');

    // Physical return APPROVED, received by Warehouse (ready for Finance posting)
    $cnReceived = makeSalesTraceCreditNote($inv, 'APPROVED', 'DAMAGED_QUARANTINE', true);
    $trace2 = $service->forCreditNote($cnReceived);
    expect($trace2['current_stage_key'])->toBe('cn_posting');
    expect($trace2['steps'][2]['status'])->toBe('completed');
    expect($trace2['steps'][3]['status'])->toBe('active');

    // Price Adjustment only: omits return_receipt (3 steps), immediately ready for Finance posting once APPROVED
    $cnPriceAdj = makeSalesTraceCreditNote($inv, 'APPROVED', 'PRICE_ADJUSTMENT', false);
    $trace3 = $service->forCreditNote($cnPriceAdj);
    expect($trace3['flow_variant'])->toBe('price_adjustment');
    expect(array_column($trace3['steps'], 'key'))->toBe(['source_invoice', 'cn_approval', 'cn_posting']);
    expect($trace3['current_stage_key'])->toBe('cn_posting');
    expect($trace3['steps'][2]['status'])->toBe('active');
});
