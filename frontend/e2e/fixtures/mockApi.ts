import type { Page, Route } from "@playwright/test";

const NOW_ISO = "2026-12-15T10:00:00.000Z";
const TENANT_ID = "01945000-0000-7000-8000-000000000001";
const BU_ID = "01945000-0000-7000-8000-000000000010";
const BRANCH_ID = "01945000-0000-7000-8000-000000000020";
const USER_ID = "01945000-0000-7000-8000-000000000030";
const DEVICE_ID = "01945000-0000-7000-8000-000000000040";

const ALL_MODULES = ["INVENTORY", "PURCHASING", "SALES", "FINANCE", "HR", "POS", "CRM"];
const ALL_PERMISSIONS = [
  "dashboard.view",
  "sales.view",
  "sales.create_order",
  "sales.submit_order",
  "sales.create_invoice",
  "sales.verify_ar",
  "purchasing.view",
  "purchasing.create_po",
  "purchasing.submit_po",
  "hr.view",
  "hr.payroll_draft",
  "hr.payroll_verify",
  "hr.payroll_disburse",
  "finance.view",
  "pos.operate",
];

function buildWorkspaceContext() {
  return {
    user: {
      id: USER_ID,
      tenant_id: TENANT_ID,
      branch_id: BRANCH_ID,
      full_name: "Budi Santoso",
      email: "budi.ops@japra-e2e.id",
      staff_id: "STF-001",
      username: "budi.ops",
      is_mfa_enabled: true,
      is_tenant_admin: false,
      has_export_permission: true,
      has_online_pin: true,
      has_pos_pin: true,
      force_change_credentials: false,
      acting_as_bm_branch_id: null,
      context_version: 1,
      roles: ["BRANCH_MANAGER", "SALES_STAFF", "PURCHASING", "HR_PAYROLL"],
      permissions: ALL_PERMISSIONS,
      task_markers: [],
      branch: {
        id: BRANCH_ID,
        business_unit_id: BU_ID,
        code: "JKT-01",
        name: "Cabang Sudirman",
        timezone: "Asia/Jakarta",
        active_modules: ALL_MODULES,
      },
    },
    deputy: null,
    tenant: {
      id: TENANT_ID,
      legal_name: "PT Japra Nusantara Sejahtera",
      display_name: "Japra Nusantara",
      slug: "japra-nusantara",
      entity_type: "PT",
      sod_profile: "STRICT",
      status: "ACTIVE",
      subscription_tier: "BUSINESS",
      default_timezone: "Asia/Jakarta",
      onboarding_step: 6,
      total_onboarding_steps: 6,
      onboarding_completed_at: NOW_ISO,
      trial_ends_at: null,
      trial_days_left: null,
      auditor_email: "auditor@japra-e2e.id",
      auditor_email_status: "VERIFIED",
      pin_cooling_ends_at: null,
      is_pin_cooling_active: false,
      has_sample_data: false,
      quotas: null,
    },
    organization: {
      business_units: [
        {
          id: BU_ID,
          name: "Retail & Distribution",
          unit_type: "RETAIL",
          active_modules: ALL_MODULES,
          branches: [
            {
              id: BRANCH_ID,
              business_unit_id: BU_ID,
              code: "JKT-01",
              name: "Cabang Sudirman",
              timezone: "Asia/Jakarta",
              active_modules: ALL_MODULES,
              is_active: true,
            },
          ],
        },
      ],
      ddns: {
        can_branch_transfer: false,
        can_inter_unit_requisition: false,
        active_inventory_units_count: 1,
        union_active_modules: ALL_MODULES,
        branch_has_hr_or_accountant: true,
      },
    },
    connection: "pgsql_read",
    is_support_session: false,
    support_staff_name: null,
  };
}

function buildPosBootstrap() {
  return {
    server_time_utc: new Date().toISOString(),
    tenant: {
      id: TENANT_ID,
      slug: "japra-nusantara",
      legal_name: "PT Japra Nusantara Sejahtera",
      display_name: "Japra Nusantara",
      status: "ACTIVE",
      subscription_tier: "BUSINESS",
    },
    branch: {
      id: BRANCH_ID,
      code: "JKT-01",
      name: "Cabang Sudirman",
      timezone: "Asia/Jakarta",
      tax_scheme: "PPN_11",
      tax_rate: 0.11,
      service_charge_rate: 0,
      is_tax_inclusive: false,
      offline_sales_limit_hours: 72,
      crm_enabled: true,
    },
    device: {
      id: DEVICE_ID,
      device_name: "Kasir Utama 01",
      is_sandbox: true,
      status: "ACTIVE",
      eoek_version: 1,
      eoek_last4: "E2E1",
      token_expires_at: "2027-12-31T23:59:59.000Z",
      server_rsa_public_key: "",
    },
    actor: {
      id: USER_ID,
      full_name: "Kasir E2E",
      staff_id: "KSR-01",
      roles: ["CASHIER"],
      is_tenant_admin: false,
      is_pure_cashier: true,
    },
    offline_quota_lease: {
      device_id: DEVICE_ID,
      branch_id: BRANCH_ID,
      issued_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 72 * 3_600_000).toISOString(),
      max_shifts: 8,
      max_hours: 72,
      signature: "e2e-lease-sig",
    },
    verifiers_version: 1,
    revoked_manager_ids: [],
    manager_pin_verifiers: [],
    cashier_pin_verifiers: [],
    categories: [{ id: "cat-1", name: "Minuman", icon_key: null, sort_order: 1 }],
    catalog: [
      {
        id: "prod-kopi-01",
        category_id: "cat-1",
        category_name: "Minuman",
        category_icon_key: null,
        sku: "KOPI-AREN-01",
        barcode: "8990001112223",
        name: "Kopi Susu Gula Aren",
        short_description: "Espresso Arabika & gula aren organik",
        image_data_url: null,
        base_uom: "CUP",
        sell_price: 25000,
        tax_rate: 0.11,
        is_stock_tracked: true,
        on_hand_qty: 100,
        available_qty: 100,
        uoms: [
          {
            id: "uom-cup-1",
            uom_name: "CUP",
            conversion_to_base: 1,
            barcode: "8990001112223",
            sell_price: 25000,
          },
        ],
      },
    ],
    active_shift: {
      id: "shift-e2e-01",
      branch_id: BRANCH_ID,
      device_id: DEVICE_ID,
      cashier_id: USER_ID,
      cashier_name: "Kasir E2E",
      status: "OPEN",
      opening_float: 200000,
      opened_at: NOW_ISO,
      closed_at: null,
      expected_closing_cash: 200000,
      actual_closing_cash: null,
      variance_amount: null,
      variance_resolution: null,
      cash_in_total: 0,
      cash_out_total: 0,
    },
    shift_orders: [],
  };
}

function jsonFulfill(route: Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

export async function installJapraApiMocks(page: Page, options?: { authenticated?: boolean }) {
  let isAuthenticated = options?.authenticated ?? false;

  const salesOrders = [
    {
      id: "so-e2e-01",
      branch_id: BRANCH_ID,
      branch_code: "JKT-01",
      branch_name: "Cabang Sudirman",
      customer_id: "cust-e2e-01",
      customer_code: "CUST-001",
      customer_name: "PT Pelanggan Utama",
      customer_pic_name: "Dewi Lestari",
      customer_credit_limit: 100_000_000,
      so_number: "SO-2026-0001",
      status: "CONFIRMED",
      payment_terms_type: "CREDIT",
      discount_amount: 0,
      has_special_discount: false,
      total_amount: 1_110_000,
      notes: "E2E Sales Order",
      created_by: USER_ID,
      created_by_name: "Budi Santoso",
      created_at: NOW_ISO,
      lines: [
        {
          id: "sol-1",
          product_id: "prod-1",
          sku: "SKU-01",
          product_name: "Biji Kopi Arabika 1Kg",
          uom_name: "BAG",
          ordered_qty: 10,
          delivered_qty: 0,
          unit_price: 100_000,
          discount_amount: 0,
          tax_rate: 0.11,
          line_total: 1_110_000,
        },
      ],
    },
  ];

  const purchaseOrders = [
    {
      id: "po-e2e-01",
      branch_id: BRANCH_ID,
      branch_code: "JKT-01",
      branch_name: "Cabang Sudirman",
      supplier_id: "sup-e2e-01",
      supplier_code: "SUP-001",
      supplier_name: "CV Pemasok Kopi",
      supplier_pic_name: "Hendra Wijaya",
      supplier_payment_terms_days: 30,
      po_number: "PO-2026-0001",
      status: "APPROVED",
      total_amount: 5_550_000,
      expected_delivery_date: "2026-12-20",
      notes: "E2E Purchase Order",
      created_by: USER_ID,
      created_by_name: "Budi Santoso",
      created_at: NOW_ISO,
      lines: [
        {
          id: "pol-1",
          product_id: "prod-1",
          sku: "SKU-01",
          product_name: "Biji Kopi Arabika 1Kg",
          uom_name: "BAG",
          ordered_qty: 50,
          received_qty: 0,
          unit_price: 100_000,
          tax_rate: 0.11,
          line_total: 5_550_000,
        },
      ],
    },
  ];

  const payrollBatches = [
    {
      id: "pay-e2e-01",
      branch_id: BRANCH_ID,
      branch_name: "Cabang Sudirman",
      branch_code: "JKT-01",
      run_group_id: "grp-2026-12",
      batch_number: "PAY-202612-001",
      period_year_month: "2026-12",
      batch_scope: "STAFF",
      status: "DRAFT",
      redacted: false,
      requires_auditor_oversight: false,
      auditor_challenge_expires_at: null,
      auditor_challenge_consumed_at: null,
      auditor_signed_at: null,
      auditor_decision_reason: null,
      recipient_count: 5,
      total_gross_amount: 35_000_000,
      total_pph21_amount: 1_250_000,
      total_bpjs_employee: 700_000,
      total_bpjs_employer: 1_400_000,
      total_shortage_deduction: 0,
      total_net_amount: 33_050_000,
      created_by: USER_ID,
      created_by_name: "Budi Santoso",
      verified_by_name: null,
      verified_at: null,
      approved_by_name: null,
      approved_at: null,
      disbursed_by_name: null,
      disbursed_at: null,
      approval_item_id: null,
      notes: "Payroll Desember 2026",
      created_at: NOW_ISO,
      items: [],
      payout_batch: null,
    },
  ];

  await page.route("**/sanctum/csrf-cookie", async (route) => {
    await route.fulfill({
      status: 204,
      headers: { "set-cookie": "XSRF-TOKEN=e2e-xsrf-token; Path=/" },
      body: "",
    });
  });

  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method().toUpperCase();

    if (pathname === "/api/auth/me" || pathname === "/api/workspace/context") {
      if (!isAuthenticated) {
        return jsonFulfill(route, { message: "Unauthenticated." }, 401);
      }
      return jsonFulfill(route, buildWorkspaceContext());
    }

    if (pathname === "/api/auth/session") {
      if (!isAuthenticated) {
        return jsonFulfill(route, { authenticated: false }, 401);
      }
      return jsonFulfill(route, { authenticated: true, user: buildWorkspaceContext().user });
    }

    if (pathname === "/api/auth/login/email" && method === "POST") {
      return jsonFulfill(route, {
        status: "mfa_required",
        challenge: {
          identifier: "budi.ops@japra-e2e.id",
          role_label: "Branch Manager",
          tenant_slug: "japra-nusantara",
          tenant_name: "Japra Nusantara",
          passkey_available: false,
        },
      });
    }

    if (pathname === "/api/auth/mfa/verify" && method === "POST") {
      isAuthenticated = true;
      return jsonFulfill(route, {
        status: "authenticated",
        routing: {
          destination_path: "/dashboard",
          destination_label: "app.japra.com/dashboard",
          role_label: "Branch Manager",
          identifier: "budi.ops@japra-e2e.id",
          tenant_name: "Japra Nusantara",
          branch_label: "Cabang Sudirman",
          notes: "Authenticated with 2FA",
        },
      });
    }

    if (pathname === "/api/dashboard/summary") {
      return jsonFulfill(route, {
        kpis: {
          gross_sales_mtd: 42_500_000,
          net_profit_mtd: 12_400_000,
          pending_approvals: 2,
          low_stock_items: 1,
        },
        sales_trend: [],
        pending_approvals: [],
        low_stock_alerts: [],
      });
    }

    if (pathname === "/api/dashboard/preferences") {
      return jsonFulfill(route, { data: { layout: null } });
    }

    if (pathname === "/api/notifications") {
      return jsonFulfill(route, { unread_count: 0, notifications: [] });
    }

    if (pathname === "/api/sales/orders") {
      return jsonFulfill(route, {
        data: salesOrders,
        meta: { current_page: 1, last_page: 1, per_page: 25, total: salesOrders.length },
        status_counts: { ALL: salesOrders.length, CONFIRMED: 1 },
      });
    }

    if (pathname === "/api/sales/customers") {
      return jsonFulfill(route, { data: [] });
    }

    if (pathname === "/api/inventory/products") {
      return jsonFulfill(route, { data: [] });
    }

    if (pathname === "/api/purchasing/orders") {
      return jsonFulfill(route, {
        data: purchaseOrders,
        meta: { current_page: 1, last_page: 1, per_page: 25, total: purchaseOrders.length },
        status_counts: { ALL: purchaseOrders.length, APPROVED: 1 },
        summary: {
          total_count: 1,
          total_value: 5_550_000,
          awaiting_approval_count: 0,
          open_receiving_count: 1,
        },
      });
    }

    if (pathname === "/api/purchasing/suppliers") {
      return jsonFulfill(route, { data: [] });
    }

    if (pathname === "/api/hr/payroll/batches" && method === "GET") {
      return jsonFulfill(route, {
        data: payrollBatches,
        meta: {
          branch_has_hr_or_accountant: true,
          bm_fallback_active: false,
          can_draft: true,
          can_verify: true,
          can_disburse: true,
        },
      });
    }

    if (pathname === "/api/hr/payroll/runs" && method === "POST") {
      const nextBatch = {
        ...payrollBatches[0],
        id: "pay-e2e-02",
        batch_number: "PAY-202612-002",
        notes: "Draft Payroll E2E Generated",
      };
      payrollBatches.unshift(nextBatch);
      return jsonFulfill(route, { data: [nextBatch] }, 201);
    }

    if (pathname === "/api/hr/staff") {
      return jsonFulfill(route, { data: [{ id: "emp-1", full_name: "Karyawan Satu" }], salary_access_restricted: false });
    }

    if (pathname === "/api/finance/cash-bank/overview") {
      return jsonFulfill(route, { accounts: [], summary: {} });
    }

    if (pathname === "/api/pos/auth/exchange-handoff" && method === "POST") {
      return jsonFulfill(route, {
        status: "ok",
        device_id: DEVICE_ID,
        device_token: "e2e-pos-device-token",
        device_bearer_token: "e2e-pos-device-token",
        is_sandbox: true,
      });
    }

    if (pathname === "/api/pos/bootstrap") {
      return jsonFulfill(route, { data: buildPosBootstrap() });
    }

    if (pathname === "/api/pos/heartbeat" && method === "POST") {
      return jsonFulfill(route, {
        status: "ok",
        server_time_utc: new Date().toISOString(),
        token_expires_at: "2027-12-31T23:59:59.000Z",
        tenant_status: "ACTIVE",
        verifiers_version: 1,
        revoked_manager_ids: [],
        committed_client_uuids: [],
        resolved_client_uuids: [],
        quarantined_acknowledged_uuids: [],
      });
    }

    return jsonFulfill(route, { data: [] });
  });
}
