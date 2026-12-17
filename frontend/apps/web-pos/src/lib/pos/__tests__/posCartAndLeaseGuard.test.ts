import type { PosCatalogProductDto } from "@japra/api-contract";
import { describe, expect, it } from "vitest";
import {
  addProductLine,
  changeProductLineUom,
  updateProductLineNote,
  updateProductLineQty,
} from "@/lib/pos/cartLineReducers";
import { detectBackwardClockTamper, evaluateOfflineGuard } from "@/lib/pos/leaseGuard";
import type { PosStoredLeaseState } from "@/lib/pos/indexedDbTypes";
import { buildPosCsp } from "@/lib/security/csp";

const sampleProduct: PosCatalogProductDto = {
  id: "prod-01",
  category_id: "cat-01",
  category_name: "Beverages",
  category_icon_key: null,
  sku: "KOPI-01",
  barcode: "8991234567890",
  name: "Kopi Susu Gula Aren",
  short_description: null,
  image_data_url: null,
  base_uom: "CUP",
  sell_price: 22000,
  tax_rate: 0.11,
  is_stock_tracked: true,
  on_hand_qty: 50,
  available_qty: 50,
  uoms: [
    { id: "uom-cup", uom_name: "CUP", conversion_to_base: 1, barcode: "8991234567890", sell_price: 22000 },
    { id: "uom-box", uom_name: "BOX", conversion_to_base: 6, barcode: "8991234567896", sell_price: 120000 },
  ],
};

describe("web-pos Offline Cart, Lease Guard & CSP (L2-FE-02)", () => {
  it("adds, increments, switches UOM, and annotates cart lines accurately", () => {
    let lines = addProductLine([], sampleProduct);
    lines = addProductLine(lines, sampleProduct);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.qty).toBe(2);
    expect(lines[0]?.unit_price).toBe(22000);

    lines = changeProductLineUom(lines, "prod-01", "CUP", "BOX");
    expect(lines[0]?.uom_name).toBe("BOX");
    expect(lines[0]?.conversion_to_base).toBe(6);
    expect(lines[0]?.unit_price).toBe(120000);

    lines = updateProductLineNote(lines, "prod-01", "BOX", "Es terpisah");
    expect(lines[0]?.note).toBe("Es terpisah");

    lines = updateProductLineQty(lines, "prod-01", "BOX", 0, true);
    expect(lines).toHaveLength(0);
  });

  it("evaluates 72h offline lease expiry and backward clock tampering", () => {
    const expiredState: PosStoredLeaseState = {
      lease: {
        device_id: "dev-1",
        branch_id: "branch-1",
        max_hours: 72,
        max_shifts: 8,
        issued_at: new Date(Date.now() - 80 * 3_600_000).toISOString(),
        expires_at: new Date(Date.now() - 8 * 3_600_000).toISOString(),
        signature: "test-lease-signature",
      },
      last_online_sync_at: new Date(Date.now() - 75 * 3_600_000).toISOString(),
      offline_closed_shifts_count: 1,
      last_seen_monotonic_ms: Date.now() + 600_000,
      manual_clock_offset_ms: 0,
      clock_tampered: false,
      manual_clock_calibrated: false,
    };

    const guard = evaluateOfflineGuard(expiredState, false, 72);
    expect(guard.leaseExpired).toBe(true);
    expect(guard.hardExportOnlyLock).toBe(false);
    expect(detectBackwardClockTamper(expiredState)).toBe(true);
  });

  it("enforces strict POS CSP in production mode", () => {
    const csp = buildPosCsp({ isDev: false });
    expect(csp).toContain("frame-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("'unsafe-eval'");
  });
});
