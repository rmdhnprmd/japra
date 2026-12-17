import type { PosBootstrapDto } from "@japra/api-contract";
import { describe, expect, it, vi } from "vitest";
import { buildEscPosPlainText } from "@/lib/pos/escposPrint";
import type { OfflineOrderRecord, OfflineShiftRecord, PosStoredLeaseState } from "@/lib/pos/indexedDbTypes";
import { evaluateOfflineGuard } from "@/lib/pos/leaseGuard";

vi.mock("@/lib/pos/indexedDb", () => ({
  idbPut: vi.fn(async () => undefined),
  idbGet: vi.fn(async () => undefined),
  idbGetAll: vi.fn(async () => []),
  idbDelete: vi.fn(async () => undefined),
}));
import {
  computeExpectedShiftClosingCash,
  computeShiftChannelBreakdown,
  recordLocalOrderSale,
} from "@/lib/pos/posCheckoutActions";
import { buildSyncBatchPayload } from "@/lib/pos/posSyncPayload";

const sampleBootstrap: PosBootstrapDto = {
  server_time_utc: "2026-12-16T10:00:00Z",
  tenant: {
    id: "ten-1",
    slug: "retail-1",
    display_name: "Retail 1",
    status: "ACTIVE",
    subscription_tier: "BUSINESS",
  },
  branch: {
    id: "br-1",
    code: "JKT1",
    name: "Cabang Jakarta",
    timezone: "Asia/Jakarta",
    tax_scheme: "NONE",
    tax_rate: 0,
    service_charge_rate: 0,
    is_tax_inclusive: false,
    offline_sales_limit_hours: 72,
    crm_enabled: true,
  },
  device: {
    id: "dev-1",
    device_name: "POS-01",
    is_sandbox: false,
    status: "ACTIVE",
    eoek_version: 1,
    eoek_last4: "1234",
    token_expires_at: null,
    server_rsa_public_key: "pk",
  },
  actor: {
    id: "usr-1",
    full_name: "Kasir Test",
    staff_id: "CSH-01",
    roles: ["CASHIER"],
    is_tenant_admin: false,
    is_pure_cashier: true,
  },
  offline_quota_lease: {
    device_id: "dev-1",
    branch_id: "br-1",
    issued_at: "2026-12-16T08:00:00Z",
    expires_at: "2026-12-19T08:00:00Z",
    max_shifts: 8,
    max_hours: 72,
    signature: "sig",
  },
  verifiers_version: 1,
  revoked_manager_ids: [],
  manager_pin_verifiers: [],
  cashier_pin_verifiers: [],
  categories: [],
  catalog: [],
  payment_channels: [
    {
      id: "ch-cash",
      branch_id: "br-1",
      code: "CASH",
      name: "Tunai Kasir",
      payment_method: "CASH",
      card_type: "CASH",
      clearing_coa_id: "coa-1101",
      mdr_rate_pct: 0,
      requires_edc_details: false,
      bank_name: null,
      terminal_tid: null,
      sort_order: 1,
    },
    {
      id: "ch-bca",
      branch_id: "br-1",
      code: "EDC_BCA_DEBIT",
      name: "EDC BCA Debit",
      payment_method: "DEBIT_CARD",
      card_type: "DEBIT",
      clearing_coa_id: "coa-1104",
      mdr_rate_pct: 0.15,
      requires_edc_details: true,
      bank_name: "BCA",
      terminal_tid: "TID-01",
      sort_order: 2,
    },
  ],
  crm_vouchers: [],
  active_shift: null,
  shift_orders: [],
};

const sampleShift: OfflineShiftRecord = {
  id: "sh-1",
  client_generated_uuid: "01950000-0000-7000-8000-000000000001",
  shift_number: "SH-01",
  cashier_user_id: "usr-1",
  cashier_name: "Kasir Test",
  is_cover_shift: false,
  cover_shift_reason: null,
  cover_shift_expires_at: null,
  status: "OPEN",
  opening_cash_float: 100000,
  opened_at: "2026-12-16T08:00:00Z",
  cash_movements: [],
  sync_status: "PENDING_SYNC",
};

describe("web-pos Split-Tender, EDC Details, CRM Redemption & Z-Report Breakdown", () => {
  it("records offline split-tender order with voucher + loyalty points, updates expected cash & Z-report, and serializes sync payload", async () => {
    const leaseState: PosStoredLeaseState = {
      lease: sampleBootstrap.offline_quota_lease,
      last_online_sync_at: new Date().toISOString(),
      offline_closed_shifts_count: 0,
      last_seen_monotonic_ms: Date.now(),
      manual_clock_offset_ms: 0,
      clock_tampered: false,
      manual_clock_calibrated: false,
    };
    const guard = evaluateOfflineGuard(leaseState, false, 72);

    // Gross 175.000 - Voucher 20.000 - 50 pts (5.000) = Net Payable 150.000 (50k Cash + 100k EDC BCA Debit)
    const saleRes = await recordLocalOrderSale({
      bootstrap: sampleBootstrap,
      shift: sampleShift,
      lines: [
        {
          product_id: "prod-1",
          sku: "SKU-1",
          product_name: "Produk Test",
          uom_name: "Pcs",
          conversion_to_base: 1,
          qty: 1,
          unit_price: 175000,
          tax_rate: 0,
          discount_amount: 0,
          uoms: [],
          base_uom: "Pcs",
          base_sell_price: 175000,
        },
      ],
      cartDiscountAmount: 0,
      paymentMethod: "SPLIT",
      customerId: "cust-1",
      isOnline: false,
      leaseState,
      guard,
      existingShiftOrders: [],
      saleOptions: {
        voucherCode: "HEMAT20",
        voucherDiscountAmount: 20000,
        redeemedPoints: 50,
        loyaltyRedeemAmount: 5000,
        payments: [
          {
            pos_payment_channel_id: "ch-cash",
            payment_method: "CASH",
            amount: 50000,
            tendered_amount: 50000,
            change_amount: 0,
          },
          {
            pos_payment_channel_id: "ch-bca",
            payment_method: "DEBIT_CARD",
            amount: 100000,
            approval_code: "APV987654",
            rrn: "000123456789",
            last4: "4321",
          },
        ],
      },
    });

    expect(saleRes.ok).toBe(true);
    if (!saleRes.ok) return;

    const order: OfflineOrderRecord = saleRes.order;
    expect(order.payment_method).toBe("SPLIT");
    expect(order.total_amount).toBe(150000);
    expect(order.voucher_code).toBe("HEMAT20");
    expect(order.loyalty_points_redeemed).toBe(50);
    expect(order.payments).toHaveLength(2);
    expect(order.payments?.[1]?.mdr_amount).toBe(150);

    // Expected cash = 100.000 float + 50.000 CASH leg only (NOT 150.000!)
    expect(computeExpectedShiftClosingCash(sampleShift, [order])).toBe(150000);

    // Channel breakdown splits Cash vs EDC BCA Debit
    const breakdown = computeShiftChannelBreakdown([order]);
    expect(breakdown).toHaveLength(2);
    expect(breakdown.find((b) => b.paymentMethod === "CASH")?.grossAmount).toBe(50000);
    expect(breakdown.find((b) => b.paymentMethod === "DEBIT_CARD")?.grossAmount).toBe(100000);
    expect(breakdown.find((b) => b.paymentMethod === "DEBIT_CARD")?.mdrAmount).toBe(150);

    // Sync payload carries payments, voucher_code, and redeemed_points
    const syncPayload = buildSyncBatchPayload({
      pendingShifts: [sampleShift],
      allOrders: [order],
      chunkSaleOrders: [order],
      chunkVoidOrders: [],
      leaseState,
    });
    expect(syncPayload.orders[0]?.voucher_code).toBe("HEMAT20");
    expect(syncPayload.orders[0]?.redeemed_points).toBe(50);
    expect(syncPayload.orders[0]?.payments).toHaveLength(2);
    expect(syncPayload.orders[0]?.payments[1]?.approval_code).toBe("APV987654");

    // ESC/POS thermal receipt prints split breakdown & approval code & voucher
    const receiptText = buildEscPosPlainText({
      storeName: "Retail 1",
      branchName: "Cabang Jakarta",
      order,
    });
    expect(receiptText).toContain("HEMAT20");
    expect(receiptText).toContain("EDC BCA Debit");
    expect(receiptText).toContain("Appr:APV987654");
  });
});
