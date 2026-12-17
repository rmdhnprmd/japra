# Role Workflow Guides — JapraERP

Welcome to the **JapraERP** user guides. These guides help **trial evaluators** and **active users** understand how each role works, how to run daily tasks, and why the system locks certain menus or actions.

---

## First Time Using JapraERP?

If you are a business owner setting up a new workspace, start here:
- **[00 — Start Here (Initial Setup, Team Invites & Sign-In)](00-mulai-di-sini.md)**

---

## Which Role Am I?

Pick the guide that matches your role:

| Role in App | Best For | App | Guide |
| --- | --- | --- | --- |
| **Tenant Admin (Owner)** | Company owner and primary workspace administrator | `web-erp` | [01 — Owner / Tenant Admin](01-owner-tenant-admin.md) |
| **Co-Admin** | Partner or second admin sharing full control with the Owner | `web-erp` | [02 — Co-Admin](02-co-admin.md) |
| **Branch Manager** | Branch head, Level 1 approver, and POS supervisor | `web-erp` | [03 — Branch Manager](03-branch-manager.md) |
| **Branch Accountant** | Accounting staff handling sales invoices, AR receipts/deposits, 3-way match, AP payments/`1125` credit, and banking | `web-erp` | [04 — Branch Accountant](04-accountant.md) |
| **Purchasing Staff** | Procurement staff managing requisitions (PR), RFQs, purchase orders, debit notes, draft bills, and suppliers | `web-erp` | [05 — Purchasing Staff](05-purchasing.md) |
| **Warehouse Staff** | Warehouse staff handling goods receipt (GRN), stock opname, and delivery orders | `web-erp` | [06 — Warehouse Staff](06-warehouse-staff.md) |
| **HR & Payroll** | HR staff managing shifts, attendance, leave, and draft payroll | `web-erp` | [07 — HR & Payroll](07-hr-payroll.md) |
| **Sales Staff** | Sales team handling quotations, sales orders, CRM, and marketplaces | `web-erp` | [08 — Sales Staff](08-sales-staff.md) |
| **Project Staff** | Project team tracking milestones, deliverables, and timesheets | `web-erp` | [09 — Project Staff](09-project-staff.md) |
| **POS Cashier** | Store cashier at the checkout counter (including offline mode) | `web-pos` | [10 — POS Cashier](10-kasir-pos.md) |

> [!TIP] Not sure which role you hold?
> Check the role badge at the bottom of the left sidebar in `web-erp`. If you can open only the register screen (`web-pos`), your account holds the **POS Cashier** role.

---

## Role vs Module Access Summary (Default)

This table shows the modules each role accesses by **default** (the Owner can customize branch role permissions in **Workspace → Roles & Permissions**):

| Module | Owner / Co-Admin | Branch Manager | Accountant | Purchasing | Warehouse | HR & Payroll | Sales | Project | POS Cashier |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Approvals** | Final / L2 | Branch / L1 | *My Submissions* | *My Submissions* | *My Submissions* | *My Submissions* | *My Submissions* | *My Submissions* | — |
| **Dashboard** | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| **Sales (Quotation, SO, Credit Note)** | View | ✓ | View + Invoice + Receipt/AR | — | — | — | ✓ (no Invoice/Receipt) | — | — |
| **Purchasing (PR, RFQ, PO, Bill, Debit Note, AP Payment)** | View | ✓ (+ GRN) | Verify, Post DN & Pay AP | ✓ (no GRN/Pay) | GRN & DN Return | — | — | — | — |
| **Inventory** | View | ✓ | View + Reconcile & Valuation | View stock + Replenishment | ✓ | — | View stock & Valuation | — | — |
| **Finance** | View | View | ✓ | — | — | — | — | — | — |
| **HR & Payroll** | View + Final & Disburse | Staff, Shifts, Leave | Verify Payroll | — | — | ✓ (Draft Payroll) | — | — | — |
| **Point of Sale** | Reports + Quarantine | Supervisor & Void PIN | Reports + Quarantine | — | — | — | — | — | ✓ (`web-pos`) |
| **Add-on: Manufacturing** | View | ✓ | View | View | View | — | — | — | — |
| **Add-on: Projects & Timesheets** | View | ✓ | View | — | — | View | — | ✓ | — |
| **Add-on: CRM & Loyalty** | View | ✓ | — | — | — | — | ✓ | — | View |
| **Add-on: Asset & Maintenance** | View | ✓ | Verify Depreciation | — | ✓ | — | — | — | — |
| **Add-on: Sales Channels** | View | ✓ | Settlement | — | — | — | ✓ | — | — |
| **Workspace & Billing** | ✓ | — | — | — | — | — | — | — | — |

---

## Cross-Role Workflows & Quick Help

- **[Cross-Role Workflows (Handoffs)](alur-lintas-role.md)** — End-to-end diagrams for Purchasing, Sales, Payroll, and POS.
- **[FAQ: Why Can't I…? ](faq-kenapa-tidak-bisa.md)** — Quick answers when buttons are locked, menus disappear, or Segregation of Duties (SoD) blocks an action.
