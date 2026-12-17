# Tenant Admin / Owner (Workspace Owner)

## Who You Are

You are the owner and top administrator of the JapraERP workspace, created automatically when you sign up at `/signup`. You can customize branch roles by duplicating them in **Roles & Permissions**; this guide covers the **DEFAULT** permissions of **Tenant Admin**. You configure business units, branches, members, roles, approval limits, and billing, while serving as the executive approver (Tier 2) and final cross-branch payroll approver.

---

## How to Sign In

- **Primary app:** **Web ERP** (`/login`, **Email Sign-In** tab) with your **Work email** and **Password** (minimum 10 characters with uppercase, lowercase, numbers, and symbols).
- **Security:** **2FA (TOTP)** is required on paid plans (optional during Trial). You also use your 6–8 digit **Tenant Admin Online PIN** to authorize sensitive actions.
- **POS app:** to pair POS terminals or close an emergency store shift, sign in to **Web POS** (`/login`, **Manager / Admin Email** tab) with the same work email and password.

---

## Menus You See

When the workspace is active, your sidebar groups into three sections (**OPERATIONS**, **ADD-ON MODULES**, and **WORKSPACE**), plus the branch selector (*Workspace Scope*) at the top and your profile menu at the bottom left (**Settings** → `/profile/security`, **Sign Out**). Outside Trial (unless operating in *Acting as Branch Manager* mode), **OPERATIONS** and **ADD-ON MODULES** carry a **View Only** badge to enforce **SoD** (*Segregation of Duties*).

| Group | Menu | Sub-menus | Purpose |
| :--- | :--- | :--- | :--- |
| **OPERATIONS** | **Approvals** | `Needs my decision`, `Payroll final`, `History` | Decide Tier 2 escalations, grant final payroll approval, and review decision history (`/approvals`). |
| **OPERATIONS** | **Dashboard** | — | Cross-branch executive summary: sales charts, monthly targets (**Set Monthly Sales Target**), cash & bank, **AR** vs **AP**, approval health, SoD alerts, and widget customization (**Customize**) (`/dashboard`). |
| **OPERATIONS** | **Sales** | `Quotations`, `Sales Orders`, `Invoices`, `Receipts`, `Credit Notes`, `Customers` | Monitor quotations, **SO** (*Sales Orders*), sales invoices, customer **Receipts/Deposits**, credit notes, and customer credit balances. |
| **OPERATIONS** | **Purchasing** | `Requisitions`, `RFQs & Quotes`, `Purchase Orders`, `Goods Received`, `Supplier Bills`, `AP Payments`, `Debit Notes`, `Suppliers` | Monitor **PRs**, **RFQs**, **POs** (*Purchase Orders*), **GRNs** (inventory units only), supplier bills, **AP Payments/DP**, **Debit Notes**, and **`1125`** supplier credit balances. |
| **OPERATIONS** | **Inventory** *(inventory units only)* | `Products`, `Stock Movements`, `Stock Opname`, `Stock Adjustments`, `Replenishment`, `Valuation & Aging`, `Branch Transfer`, `Batch, Expiry & Bins` | Monitor product catalog, stock movements, **Stock Opname**, **Stock Adjustments**, **Replenishment**, **Valuation & Aging** (GL `1130` reconciliation & aging), branch transfers (hidden during Trial or when rules aren't met), and batch/expiry tracking. |
| **OPERATIONS** | **Finance** | `Accounts Payable`, `Cash & Bank`, `Journal Entries`, `Chart of Accounts`, `Accounting Periods`, `Financial Reports`, `Multi-Currency & Consolidation` | Monitor AP, cash & bank, journal entries, COA, accounting periods, financial reports (including **Cash Flow** & CSV/PDF exports), and currency consolidation. |
| **OPERATIONS** | **HR & Payroll** | `Staff & Compensation`, `Attendance`, `Work Shifts`, `Leave Requests`, `Payroll Runs` | Monitor staff records, attendance, work shifts, leave requests, and disburse (`Disburse`) approved payroll runs. |
| **ADD-ON MODULES** *(when active on branch; `Upgrade` locked on Basic except POS)* | **Point of Sale** | `Closing & Z-Reports`, `Sync Resolution Center`, `Quarantined Batches` | Monitor **Z-Reports** (cashier shift close reports), offline sync status, and quarantined POS batches (`/pos`). |
| **ADD-ON MODULES** | **Manufacturing** *(Add-on, Business+ plans)* | — | Monitor bills of materials (BOM) and *Work Orders* (`/manufacturing`). |
| **ADD-ON MODULES** | **Projects & Timesheets** *(Add-on, Business+ plans)* | `Projects`, `Timesheets` | Monitor projects, milestones, and timesheets (`/projects`). |
| **ADD-ON MODULES** | **CRM & Loyalty** *(Add-on, Business+ plans)* | — | Monitor customer leads, vouchers, and loyalty points (`/crm`). |
| **ADD-ON MODULES** | **Asset & Maintenance** *(Add-on, Business+ plans)* | — | Monitor fixed assets and maintenance schedules (`/assets`). |
| **ADD-ON MODULES** | **Sales Channels** *(Add-on, Business+ plans)* | — | Monitor marketplace orders and sales channels (`/sales-channels`). |
| **WORKSPACE** | **Units & Branches** | — | Manage company branding, business units, branches, and quotas (`/workspace/units`). |
| **WORKSPACE** | **Members** | `Team Members`, `Deputy Approver` | Invite staff, assign roles, transfer/deactivate members, and appoint temporary approver delegates (`/workspace/members`). |
| **WORKSPACE** | **Roles & Permissions** | — | Inspect 10 built-in roles and create *Custom Roles* *(Business+)* from branch roles (`/workspace/roles`). |
| **WORKSPACE** | **Controls & SoD** | — | Configure *Auditor Email*, SoD profile, *Single-Owner Override*, and approval limits/SLAs (`/workspace/controls`). |
| **WORKSPACE** | **Billing** | — | View active plan, branch/unit/POS quotas, and account restoration (`/workspace/billing`). |
| **WORKSPACE** | **Activity Log** | — | Inspect immutable audit trails and export CSV *(Business+)* (`/workspace/activity-log`). |

> [!WARNING] Emergency Mode (`Hard Suspended`)
> If the subscription enters **Hard Suspended**, the sidebar switches to **RECOVERY ROUTES** with four routes only: **Billing & Restore**, **Units & Branches**, **POS Backup & Quarantine**, and **Account Security**.

---

## Core Workflows

### Decide Escalated Approvals & Final Payroll
1. Open **Approvals** (`/approvals`), then select **Needs my decision** (this tab ignores the sidebar branch filter so all cross-branch escalations stay visible) or **Payroll final**.
2. Click a submission row to open the detail panel and review document attachments, **SLA** (*Service Level Agreement*) status, and submitter trail.
3. Enter **Decision Notes** when needed (mandatory for rejections/revisions; minimum 10 characters for *Single-Owner Override*).
4. If prompted (e.g., **Period Reopen**, **Single-Owner Override**, or **Owner Payroll** on *Light* profile), enter your **Tenant Admin Online PIN**.
5. Click **Approve** (or **Approve (Single-Owner Override)**), **Request Changes**, or **Reject**.
   - **AR Verification (`AR_VERIFICATION`):** the detail drawer displays the live invoice open balance, any linked Credit Notes, and an explicit **Allow Overpayment** confirmation when the transfer exceeds remaining AR (surplus posts to `2115 Customer Credit Liability`).
   - **Customer Refund (`CUSTOMER_REFUND`):** because cash leaves the bank, customer credit refunds are **excluded from Bulk Approve** and require individual review. A **Deputy Approver** can only approve `CUSTOMER_REFUND` if explicitly granted **Bank Settlement** (`grant_bank_settlement`) permission.
6. For low-risk items (≤ 10% of *Manager Limit* and bulk-eligible), select multiple rows and click **Bulk Approve**.

### Disburse Approved Payroll
1. Open **HR & Payroll → Payroll Runs** (`/hr/payroll`).
2. Select a payroll batch verified by **Branch Accountant** and approved at the final stage.
3. Run **Disburse** to mark the batch paid.

### Manage Business Units, Branches & Company Identity
1. Open **Workspace → Units & Branches** (`/workspace/units`).
2. In **Company Profile & Main Logo**, update **Company Display Name** or upload a logo, then click **Save Changes**. Click **Edit Legal Name** (requires **Online PIN**) if your legal entity name changes.
3. Use **Add Business Unit** and **Add New Branch** to add units or branches within your plan quota (including choosing **Active Add-on Modules** for the branch).
4. Click **Edit** (**Edit Branch Details**, including toggling **Active Add-on Modules** per branch), **POS Devices**, or **Archive / Restore** on any branch row to update details or status.
5. On `/dashboard`, you can also set monthly branch targets via **Set Monthly Sales Target** and tailor bento widgets via **Customize** (plus sidebar shortcuts under `/profile/security` → **Navigation**).

### Invite Members, Transfer Branches & Appoint a Deputy Approver
1. Open **Workspace → Members** (`/workspace/members`) and click **Add Member** to register staff (use **Work Email** for office/manager roles, or **Direct Staff ID** for Cashiers and Warehouse Staff).
2. To transfer an active branch member, open the row action menu (`...`) → **Move**, verify the pre-check (no open POS shifts), pick **Destination Branch**, enter **Online PIN**, and confirm. Existing staff sessions revoke automatically.
3. To deactivate a member, click `...` → **Deactivate** (blocked while open POS shifts or unpaid *shortage claims* remain).
4. To appoint a temporary approval substitute while away, open **Deputy Approver**, choose a trusted branch member (not another admin or Cashier-only account), set start/end dates, check special permissions if needed, enter **Online PIN**, and save.

### Configure Controls, SoD & Approval Limits
1. Open **Workspace → Controls & SoD** (`/workspace/controls`).
2. Register and verify an **Independent Auditor Email** (must differ from yours) to unlock advanced controls.
3. In **Approval Rules**, adjust **Manager Limit**, **Hard Cap**, **Branch SLA**, or **TA SLA**, then save (tightening applies without PIN and escalates queued items; loosening requires 2FA, verified Auditor Email, and **Online PIN**).
4. For `CV`/`UMKM` entities, manage the SoD profile or toggle **Single-Owner Override** in **SoD Profile & Single-Owner Override**.

### Review Audit Logs & Handle POS Emergencies
- Open **Workspace → Activity Log** (`/workspace/activity-log`) to filter events by type, SoD rule code, or keyword. On **Trial**, **Business**, and **Enterprise**, click **Export CSV (Streaming)** to download logs.
- Open **Point of Sale → Quarantined Batches** (`/pos?tab=quarantine`) or **Terminals** (`/pos?tab=devices`) to provision test terminal `SANDBOX-POS-01` (during Trial), run *Force Close Shift* on stuck registers, or reconcile quarantined offline batches.

---

## Handoffs with Other Roles

- **Upstream (Before You):**
  - **Branch Manager** escalates branch transactions exceeding *Manager Limit* or branch SLA.
  - **HR & Payroll** and **Branch Accountant** prepare and verify payroll batches before they enter **Payroll final**.
  - **Branch Accountant** submits **Period Reopen** requests (requiring 2FA + Online PIN), escalated **AR Verification** (`AR_VERIFICATION`), and **Customer Refund** (`CUSTOMER_REFUND`) disbursements for your decision.
- **Downstream (After You):**
  - **Purchasing Staff**, **Sales Staff**, **Warehouse Staff**, and **Branch Accountant** issue documents, receive **GRN**, run **3-way match** (PO, GRN, and supplier bill), handle **Debit Note** return dispatches and GL adjustments, record **AP Payments / Apply Credit `1125`**, or process payments once approved.
  - You share oversight and approval duties with **Co-Admin**, or delegate routine approvals temporarily to a **Deputy Approver**.

---

## Why Can't I…?

- **Q:** Why do **OPERATIONS** menus show **View Only** and block creating transactions (PO, SO, Journal)?
  **A:** Under **STRICT** SoD outside Trial, Tenant Admin is restricted to viewing and approving—never creating branch transactions—to prevent maker-checker conflicts. Branch staff or the **Branch Manager** create branch transactions.

- **Q:** Why can't I approve my own submission (e.g., during Trial or on `LIGHT` profile)?
  **A:** Self-approval is blocked by default. On `LIGHT`, you can run **Approve (Single-Owner Override)** if *Single-Owner Override* is enabled in `/workspace/controls`, **Auditor Email** is `VERIFIED`, **2FA** is active, the amount stays within **Hard Cap**, you enter your **Online PIN**, and you provide at least 10 characters of notes. For **Owner Payroll**, an active **Co-Admin** must approve it instead.

- **Q:** Why did loosening **Manager Limit** / **Hard Cap** or approving **Period Reopen** fail?
  **A:** High-risk actions require four conditions simultaneously: active **2FA (TOTP)** on your account, a `VERIFIED` **Auditor Email**, no active **24-Hour High-Risk Cooling Period** (from resetting Online PIN), and a valid **Online PIN**.

- **Q:** Why can't I deactivate a member or archive a branch?
  **A:** The system blocks removal while the member or branch has an `OPEN` POS shift (close or *Force Close Shift* first), an unresolved cash *shortage claim*, or when the branch is the sole active branch remaining.

- **Q:** Why are **Export CSV (Streaming)** in Activity Log and **Duplicate to Custom Role** in Roles & Permissions locked?
  **A:** Both features require **Trial**, **Business**, or **Enterprise / Custom** plans and are locked on **Basic**.

---

## Tips & Common Pitfalls

- **Never reset your Online PIN unless truly forgotten:** use **Change (No Cooling)** in `/profile/security` if you know your current PIN. **Reset PIN (24h Cooling)** freezes all high-risk workspace actions for 24 hours.
- **Enable 2FA TOTP and verify Auditor Email during Trial:** don't wait until you need to loosen limits or reopen an accounting period, as verification takes setup time.
- **Store your 10 2FA Recovery Codes safely:** these codes restore access if you lose or replace your authenticator phone.
- **Clear sample data before live transactions:** if you loaded sample data during onboarding, click **Clear Trial Sample Data** on `/dashboard` before your team enters production records.

---

← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
