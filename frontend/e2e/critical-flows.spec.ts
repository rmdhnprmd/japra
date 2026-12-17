import { expect, test } from "@playwright/test";
import { installJapraApiMocks } from "./fixtures/mockApi";

const ERP_BASE_URL = process.env.PW_ERP_BASE_URL ?? "http://localhost:3000";
const POS_BASE_URL = process.env.PW_POS_BASE_URL ?? "http://localhost:3001";

test.describe("JapraERP Critical Path E2E Suite (L2-FE-02)", () => {
  test("Public landing page & Auth/MFA verification flow route cleanly to ERP dashboard", async ({
    page,
  }) => {
    await installJapraApiMocks(page, { authenticated: false });

    // 1. Public marketing smoke
    await page.goto(`${ERP_BASE_URL}/`, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveTitle(/JapraERP/);

    // 2. Auth Email + Turnstile + MFA 2FA challenge
    await page.goto(`${ERP_BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    await page.locator("#auth-work-email").fill("budi.ops@japra-e2e.id");
    await page.locator("#auth-password").fill("StrongPass#2026");

    // Wait for non-interactive dev Turnstile verification badge
    await expect(page.getByText("Browser verified")).toBeVisible();
    await page.getByRole("button", { name: /Sign In to Workspace/i }).click();

    // Expect transition to 2FA TOTP challenge
    await expect(page.getByText("Two-factor verification")).toBeVisible();
    for (let i = 0; i < 6; i += 1) {
      await page.locator(`#mfa-totp-${i}`).fill(String(i + 1));
    }
    await page.getByRole("button", { name: /Verify & Continue/i }).click();

    // Expect post-login authenticated routing card or redirect to /dashboard
    await expect(page.getByText(/Japra Nusantara|Cabang Sudirman|Dashboard/i).first()).toBeVisible();
  });

  test("Sales O2C workspace renders confirmed Sales Orders and totals", async ({ page }) => {
    await installJapraApiMocks(page, { authenticated: true });

    await page.goto(`${ERP_BASE_URL}/sales/orders`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Sales Orders \(SO\)/i })).toBeVisible();
    await expect(page.locator("table").getByText("SO-2026-0001")).toBeVisible();
    await expect(page.locator("table").getByText("PT Pelanggan Utama")).toBeVisible();
  });

  test("Purchasing P2P workspace renders approved Purchase Orders and summary", async ({ page }) => {
    await installJapraApiMocks(page, { authenticated: true });

    await page.goto(`${ERP_BASE_URL}/purchasing/orders`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Purchase Orders/i })).toBeVisible();
    await expect(page.locator("table").getByText("PO-2026-0001")).toBeVisible();
    await expect(page.locator("table").getByText("CV Pemasok Kopi")).toBeVisible();
  });

  test("HR Payroll workspace renders PPh 21 / BPJS batch register and opens New Payroll Run modal", async ({
    page,
  }) => {
    await installJapraApiMocks(page, { authenticated: true });

    await page.goto(`${ERP_BASE_URL}/hr/payroll`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /^Payroll$/i })).toBeVisible();
    await expect(page.getByText("PAY-202612-001")).toBeVisible();

    await page.getByRole("button", { name: /New Payroll Run/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("POS Terminal completes offline cash checkout into IndexedDB when network drops", async ({
    context,
    page,
  }) => {
    await installJapraApiMocks(page, { authenticated: true });

    await page.goto(`${POS_BASE_URL}/pos/register?handoff_code=E2E-HANDOFF`, {
      waitUntil: "domcontentloaded",
    });

    // Wait for catalog product to render from bootstrap
    const productBtn = page.getByRole("button", { name: /Kopi Susu Gula Aren/i }).first();
    await expect(productBtn).toBeVisible();
    await productBtn.click();

    // Simulate real network outage (offline continuity mode)
    await context.setOffline(true);

    const payButton = page.getByRole("button", { name: /Bayar.*\(F9\)/i });
    await expect(payButton).toBeEnabled();
    await payButton.click();

    await expect(page.getByRole("dialog", { name: /Pembayaran Transaksi POS/i })).toBeVisible();

    // Confirm Cash checkout while offline
    await page.getByRole("button", { name: /Selesaikan|Konfirmasi|Bayar/i }).last().click();

    // Verify local offline receipt confirmation rendered
    await expect(page.getByText("Pembayaran Selesai")).toBeVisible();
    await expect(page.getByText(/Nomor Struk:/)).toBeVisible();

    await context.setOffline(false);
  });
});
