import type {
  PosBootstrapDto,
  PosCatalogProductDto,
  PosOrderDto,
  PosOrderType,
  ProductCategoryIconKey,
} from "@japra/api-contract";
import { calculatePosCartTotals, generateUuidV7, roundRupiah } from "@japra/shared";
import { idbPut, type OfflineOrderRecord, type OfflineShiftRecord, type PosStoredLeaseState } from "./indexedDb";
import { checkOfflineDiscountAllowed, type EvaluatedLeaseGuard } from "./leaseGuard";

export interface CartLine {
  product_id: string;
  sku: string;
  product_name: string;
  uom_name: string;
  conversion_to_base: number;
  qty: number;
  unit_price: number;
  tax_rate: number;
  discount_amount: number;
  note?: string | null;
  image_data_url?: string | null;
  category_icon_key?: ProductCategoryIconKey | null;
  uoms: PosCatalogProductDto["uoms"];
  base_uom: string;
  base_sell_price: number;
}

export async function recordLocalOrderSale(params: {
  bootstrap: PosBootstrapDto;
  shift: OfflineShiftRecord;
  lines: readonly CartLine[];
  cartDiscountAmount: number;
  paymentMethod: PosOrderDto["payment_method"];
  orderType?: PosOrderType;
  orderLabel?: string | null;
  customerId?: string | null;
  abortedQrisIntentId?: string | null;
  isOnline: boolean;
  leaseState: PosStoredLeaseState;
  guard: EvaluatedLeaseGuard;
  existingShiftOrders: readonly OfflineOrderRecord[];
}): Promise<{ ok: true; order: OfflineOrderRecord } | { ok: false; message: string }> {
  const totals = calculatePosCartTotals(
    params.lines.map((l) => ({
      qty: l.qty,
      unitPrice: l.unit_price,
      taxRate: l.tax_rate,
      discountAmount: l.discount_amount,
    })),
    {
      cartDiscountAmount: params.cartDiscountAmount,
      serviceChargeRate: params.bootstrap.branch.service_charge_rate,
      isTaxInclusive: params.bootstrap.branch.is_tax_inclusive,
      branchTaxRate: params.bootstrap.branch.tax_rate,
    },
  );

  const shiftDiscUsed = params.existingShiftOrders.reduce((sum, o) => sum + o.discount_amount, 0);
  const discCheck = checkOfflineDiscountAllowed(
    totals.grossSubtotal,
    totals.lineDiscountTotal + totals.cartDiscountTotal,
    shiftDiscUsed,
    params.isOnline,
    params.leaseState,
  );
  if (!discCheck.allowed) {
    return { ok: false, message: discCheck.reason };
  }

  const clientUuid = generateUuidV7();
  const stamp = params.guard.effectiveTimestampIso.slice(2, 10).replace(/-/g, "");
  const seq = clientUuid.slice(-4).toUpperCase();
  const receiptNumber = `POS-${params.bootstrap.branch.code}-${stamp}-${seq}`;

  const order: OfflineOrderRecord = {
    id: clientUuid,
    branch_id: params.bootstrap.branch.id,
    branch_name: params.bootstrap.branch.name,
    pos_shift_id: params.shift.id,
    pos_shift_client_uuid: params.shift.client_generated_uuid,
    shift_number: params.shift.shift_number,
    shift_status: "OPEN",
    device_id: params.bootstrap.device.id,
    cashier_user_id: params.bootstrap.actor.id,
    cashier_name: params.bootstrap.actor.full_name,
    client_generated_uuid: clientUuid,
    receipt_number: receiptNumber,
    payment_method: params.paymentMethod,
    order_type: params.orderType ?? "DIRECT",
    order_label: params.orderLabel?.trim() || null,
    subtotal_amount: totals.netSubtotal,
    discount_amount: roundRupiah(totals.lineDiscountTotal + totals.cartDiscountTotal),
    tax_amount: totals.taxAmount,
    service_charge_amount: totals.serviceChargeAmount,
    total_amount: totals.grandTotal,
    transaction_timestamp: params.guard.effectiveTimestampIso,
    is_offline_origin: !params.isOnline,
    is_voided: false,
    customer_id: params.customerId ?? null,
    aborted_qris_intent_id: params.abortedQrisIntentId ?? null,
    manual_clock_calibrated: params.leaseState.manual_clock_calibrated,
    lines: params.lines.map((l) => ({
      id: generateUuidV7(),
      product_id: l.product_id,
      sku: l.sku,
      product_name: l.product_name,
      uom_name: l.uom_name,
      qty: l.qty,
      unit_price_snapshot: l.unit_price,
      tax_rate_snapshot: l.tax_rate > 1 ? l.tax_rate / 100 : l.tax_rate,
      discount_amount: l.discount_amount,
      line_total: Math.max(0, roundRupiah(l.qty * l.unit_price - l.discount_amount)),
      note: l.note?.trim() || null,
    })),
    sale_synced: false,
    sync_status: "PENDING_SYNC",
    sync_attempts: 0,
  };

  await idbPut("offline_orders", order);
  return { ok: true, order };
}
