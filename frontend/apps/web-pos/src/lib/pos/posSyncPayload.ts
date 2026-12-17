import { generateUuidV7 } from "@japra/shared";
import type { OfflineOrderRecord, OfflineShiftRecord, PosStoredLeaseState } from "./indexedDb";
import { computeExpectedShiftClosingCash } from "./posCheckoutActions";

export function buildSyncBatchPayload(params: {
  pendingShifts: readonly OfflineShiftRecord[];
  allOrders: readonly OfflineOrderRecord[];
  chunkSaleOrders: readonly OfflineOrderRecord[];
  chunkVoidOrders: readonly OfflineOrderRecord[];
  leaseState: PosStoredLeaseState;
}) {
  const { pendingShifts, allOrders, chunkSaleOrders, chunkVoidOrders, leaseState } = params;

  const shifts = pendingShifts.map((s) => {
    const shiftRelatedOrders = allOrders.filter(
      (o) =>
        o.pos_shift_id === s.id ||
        o.pos_shift_id === s.client_generated_uuid ||
        o.pos_shift_client_uuid === s.client_generated_uuid,
    );
    const expectedClosingCash =
      s.expected_closing_cash_local ??
      s.expected_closing_cash ??
      computeExpectedShiftClosingCash(s, shiftRelatedOrders);
    const events = s.cash_movements
      .filter((m) => m.synced !== true)
      .map((m) => ({
        client_generated_uuid: m.client_generated_uuid,
        event_type: m.event_type,
        amount: m.amount,
        notes: m.notes,
        actor_id: m.actor_id ?? s.cashier_user_id,
        created_at: m.created_at,
      }));

    return {
      client_generated_uuid: s.client_generated_uuid,
      shift_number: s.shift_number,
      cashier_user_id: s.cashier_user_id,
      opening_cash_float: Number(s.opening_cash_float) || 0,
      expected_closing_cash: expectedClosingCash,
      is_cover_shift: s.is_cover_shift,
      cover_shift_reason: s.cover_shift_reason,
      opened_at: s.opened_at,
      status: s.status,
      actual_closing_cash: s.actual_closing_cash,
      variance_resolution: s.variance_resolution,
      closed_at: s.closed_at,
      events,
    };
  });

  const orders = chunkSaleOrders.map((o) => ({
    client_generated_uuid: o.client_generated_uuid,
    pos_shift_client_uuid: o.pos_shift_client_uuid ?? o.pos_shift_id,
    pos_shift_id: o.pos_shift_id,
    cashier_user_id: o.cashier_user_id ?? undefined,
    receipt_number: o.receipt_number,
    customer_id: o.customer_id ?? null,
    payment_method: o.payment_method,
    voucher_code: o.voucher_code ?? null,
    voucher_discount_amount: o.voucher_discount_amount ?? 0,
    redeemed_points: o.loyalty_points_redeemed ?? 0,
    loyalty_redeem_amount: o.loyalty_redeem_amount ?? 0,
    payments: (o.payments ?? []).map((p) => ({
      pos_payment_channel_id: p.pos_payment_channel_id ?? null,
      payment_method: p.payment_method,
      card_type: p.card_type ?? null,
      amount: p.amount,
      tendered_amount: p.tendered_amount ?? null,
      change_amount: p.change_amount ?? 0,
      approval_code: p.approval_code ?? null,
      rrn: p.rrn ?? null,
      last4: p.last4 ?? null,
      reference_code: p.reference_code ?? null,
    })),
    order_type: o.order_type ?? "DIRECT",
    order_label: o.order_label ?? null,
    subtotal_amount: o.subtotal_amount,
    discount_amount: o.discount_amount,
    tax_amount: o.tax_amount,
    service_charge_amount: o.service_charge_amount,
    total_amount: o.total_amount,
    transaction_timestamp: o.transaction_timestamp,
    aborted_qris_intent_id: o.aborted_qris_intent_id ?? null,
    manual_clock_calibrated: o.manual_clock_calibrated ?? leaseState.manual_clock_calibrated,
    lines: o.lines.map((l) => ({
      product_id: l.product_id,
      uom_name: l.uom_name,
      qty: l.qty,
      unit_price_snapshot: l.unit_price_snapshot,
      tax_rate_snapshot:
        (l.tax_rate_snapshot ?? 0) > 1 ? (l.tax_rate_snapshot ?? 0) / 100 : (l.tax_rate_snapshot ?? 0),
      discount_amount: l.discount_amount ?? 0,
      line_total: l.line_total,
      note: l.note ?? null,
    })),
  }));

  const voids = chunkVoidOrders.map((o) => ({
    client_generated_uuid: o.offline_void_uuid ?? generateUuidV7(),
    order_client_uuid: o.client_generated_uuid,
    order_client_generated_uuid: o.client_generated_uuid,
    authorizer_user_id: o.offline_void_authorizer_id,
    authorized_by_user_id: o.offline_void_authorizer_id,
    ...(o.offline_void_authorizer_pin_version !== undefined &&
    o.offline_void_authorizer_pin_version !== null
      ? { authorizer_pin_version: o.offline_void_authorizer_pin_version }
      : {}),
    ...(o.offline_void_requested_by_user_id ?? o.cashier_user_id
      ? { requested_by_user_id: o.offline_void_requested_by_user_id ?? o.cashier_user_id }
      : {}),
    reason: o.offline_void_reason ?? "Offline void",
    voided_at: o.offline_voided_at,
  }));

  return { shifts, orders, voids };
}
