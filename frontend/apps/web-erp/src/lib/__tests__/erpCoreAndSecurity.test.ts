import { getPosMessages } from "@japra/i18n";
import {
  formatIdr,
  generateUuidV7,
  isMutatingHttpMethod,
  resolveReverbEnvConfig,
  roundRupiah,
} from "@japra/shared";
import { describe, expect, it } from "vitest";
import {
  calculateDraftSalesTotals,
  computeDraftSalesLineAmounts,
  isLineDiscountExceedingSubtotal,
} from "@/components/erp/sales/shared/salesLineCalculations";
import { buildErpCsp, buildErpSecurityHeaders } from "@/lib/security/csp";

describe("web-erp Security Headers & Core Calculations (L2-FE-02)", () => {
  it("enforces hardened production CSP without unsafe-eval and with upgrade-insecure-requests", () => {
    const prodCsp = buildErpCsp({ isDev: false });
    expect(prodCsp).toContain("frame-ancestors 'none'");
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain("upgrade-insecure-requests");
    expect(prodCsp).not.toContain("'unsafe-eval'");
    expect(prodCsp).not.toContain("http://localhost:8000");

    const headers = buildErpSecurityHeaders({ nonce: "abc123", isDev: false });
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Content-Security-Policy-Report-Only"]).toContain("'nonce-abc123'");
  });

  it("computes sales draft line discounts, PPN 11%, and order totals accurately", () => {
    const line = {
      key: "l1",
      product_id: "prod-1",
      uom_name: "PCS",
      qty: "2",
      unit_price: "100000",
      discount_amount: "20000",
      tax_rate: "0.11",
    };

    const amounts = computeDraftSalesLineAmounts(line);
    expect(amounts.grossSubtotal).toBe(200000);
    expect(amounts.netSubtotal).toBe(180000);
    expect(amounts.taxAmount).toBe(19800);
    expect(amounts.lineTotal).toBe(199800);
    expect(isLineDiscountExceedingSubtotal(line)).toBe(false);

    const totals = calculateDraftSalesTotals([line]);
    expect(totals.subtotal).toBe(200000);
    expect(totals.discount).toBe(20000);
    expect(totals.tax).toBe(19800);
    expect(totals.total).toBe(199800);
    expect(totals.totalQty).toBe(2);
  });

  it("validates shared IDR formatting, UUIDv7 format, CSRF method check, Reverb env, and i18n key parity", () => {
    expect(roundRupiah(12500.6)).toBe(12501);
    expect(formatIdr(150000)).toMatch(/150\.000/);

    const uuid = generateUuidV7();
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

    expect(isMutatingHttpMethod("POST")).toBe(true);
    expect(isMutatingHttpMethod("GET")).toBe(false);

    const reverb = resolveReverbEnvConfig({
      appKey: "japra_key",
      host: "ws.japra.com",
      port: "443",
      scheme: "https",
    });
    expect(reverb).toEqual({
      appKey: "japra_key",
      wsHost: "ws.japra.com",
      wsPort: 443,
      scheme: "https",
    });

    const collectLeafKeys = (obj: Record<string, unknown>, prefix = ""): string[] =>
      Object.entries(obj).flatMap(([k, v]) => {
        const next = prefix ? `${prefix}.${k}` : k;
        return v && typeof v === "object" && !Array.isArray(v)
          ? collectLeafKeys(v as Record<string, unknown>, next)
          : [next];
      });

    const enKeys = collectLeafKeys(getPosMessages("en") as unknown as Record<string, unknown>).sort();
    const idKeys = collectLeafKeys(getPosMessages("id") as unknown as Record<string, unknown>).sort();
    expect(enKeys).toEqual(idKeys);
    expect(enKeys.length).toBeGreaterThanOrEqual(100);
  });
});
