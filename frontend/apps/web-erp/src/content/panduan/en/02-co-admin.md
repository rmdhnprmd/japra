# Co-Admin (Workspace Deputy Admin)

## Who You Are

You are a workspace deputy administrator (**Co-Tenant Admin**) appointed by the Owner or another admin via **Workspace → Members**. While the Owner can customize branch roles, this guide covers the **DEFAULT** permissions of **Co-Admin**. By default, your permission matrix matches **Tenant Admin (Owner)** identically: you operate across *All Branches (HQ)*, view all operational modules, decide Tier 2 and final payroll approvals, and manage units, branches, members, roles, SoD controls, billing, and audit logs. The key boundary protects the **Owner (Primary Tenant Admin)** account—you cannot alter the Owner's email, contact info, or role.

---

## How to Sign In

- **Primary app:** sign in to **Web ERP** (`/login`, **Email Sign-In** tab) using **Work email** and **Password** (admin policy: minimum 10 characters with uppercase, lowercase, numbers, and symbols).
- **Security:** **2FA (TOTP)** is mandatory on paid plans (deferrable during Trial). You also maintain your own 6–8 digit **Online PIN** in `/profile/security` to authorize sensitive actions.
- **POS app:** to pair new register terminals or handle emergency store supervision/shifts, sign in to **Web POS** (`/login`, **Manager / Admin Email** tab).

---

## Menus You See

The **Co-Admin** sidebar mirrors **Tenant Admin (Owner)**: **OPERATIONS**, **ADD-ON MODULES** (shown when enabled on a branch and allowed by plan), and **WORKSPACE**, with the branch scope selector (*Workspace Scope*) at the top and **Settings** (`/profile/security`) and **Sign Out** at the bottom left. On `STRICT` SoD outside Trial, **OPERATIONS** and **ADD-ON MODULES** carry a **View Only** badge to enforce **SoD** (*Segregation of Duties*).

| Group | Menu | Sub-menus | Purpose |
| :--- | :--- | :--- | :--- |
| **OPERATIONS** | **Approvals** | `Needs my decision`, `Payroll final`, `History` | Review and decide Tier 2 branch escalations, final payroll approvals (including *Owner Payroll*), and approval history (`/approvals`). |
| **OPERATIONS** | **Dashboard** | — | Monitor company-wide performance, monthly sales targets (**Set Monthly Sales Target**), cash & bank, **AR** vs **AP**, SoD alerts, and widget customization (**Customize**) (`/dashboard`). |
| **OPERATIONS** | **Sales** | `Quotations`, `Sales Orders`, `Invoices`, `Receipts`, `Credit Notes`, `Customers` | Monitor quotations, **SO** (*Sales Orders*), sales invoices, customer **Receipts/Deposits**, credit notes, and customer credit balances. |
| **OPERATIONS** | **Purchasing** | `Requisitions`, `RFQs & Quotes`, `Purchase Orders`, `Goods Received`, `Supplier Bills`, `AP Payments`, `Debit Notes`, `Suppliers` | Monitor **PRs**, **RFQs**, **POs** (*Purchase Orders*), **GRNs** (inventory units only), supplier bills, **AP Payments/DP**, **Debit Notes**, and **`1125`** supplier credit balances. |
| **OPERATIONS** | **Inventory** *(inventory units only)* | `Products`, `Stock Movements`, `Stock Opname`, `Stock Adjustments`, `Replenishment`, `Valuation & Aging`, `Branch Transfer`, `Batch, Expiry & Bins` | Monitor product catalog, stock movements, **Stock Opname**, **Stock Adjustments**, **Replenishment**, **Valuation & Aging** (GL `1130` reconciliation & aging), branch transfers (hidden during Trial or when rules aren't met), and batch/expiry tracking. |
| **OPERATIONS** | **Finance** | `Accounts Payable`, `Cash & Bank`, `Journal Entries`, `Chart of Accounts`, `Accounting Periods`, `Financial Reports`, `Multi-Currency & Consolidation` | Monitor accounts payable, cash & bank, journals, COA, accounting periods, financial reports (including **Cash Flow** & CSV/PDF exports), and multi-currency. |
| **OPERATIONS** | **HR & Payroll** | `Staff & Compensation`, `Attendance`, `Work Shifts`, `Leave Requests`, `Payroll Runs` | Monitor staff, attendance, shifts, leave, and disburse (`Disburse`) approved payroll runs. |
| **ADD-ON MODULES** *(per branch & plan)* | **Point of Sale**, **Manufacturing**, **Projects & Timesheets**, **CRM & Loyalty**, **Asset & Maintenance**, **Sales Channels** | Per module | Monitor **Z-Reports** (cashier shift close reports) & quarantined POS batches, production, projects/timesheets, CRM, fixed assets, and sales channels. |
| **WORKSPACE** | **Units & Branches** | — | Manage business units, branches, and company branding (`/workspace/units`). |
| **WORKSPACE** | **Members** | `Team Members`, `Deputy Approver` | Invite branch staff or other Co-Admins, edit staff roles, transfer branches, deactivate staff, and appoint temporary delegates (`/workspace/members`). |
| **WORKSPACE** | **Roles & Permissions** | — | View built-in roles and manage branch *Custom Roles* (`/workspace/roles`). |
| **WORKSPACE** | **Controls & SoD** | — | Configure *Auditor Email*, approval limits & SLAs, and SoD profile (`/workspace/controls`). |
| **WORKSPACE** | **Billing** | — | Monitor subscription status, branch/unit/POS quotas, and account restoration (`/workspace/billing`). |
| **WORKSPACE** | **Activity Log** | — | Inspect immutable audit logs and export CSV on supported plans (`/workspace/activity-log`). |

> [!WARNING] Emergency Mode (`Hard Suspended`)
> If the workspace enters **Hard Suspended**, you can still sign in and access **RECOVERY ROUTES** (`Billing & Restore`, `Units & Branches`, `POS Backup & Quarantine`, `Account Security`) to help restore organization access.

---

## Core Workflows

### Handle Tier 2 Approvals & Owner Payroll
1. Open **Approvals** (`/approvals`) and check **Needs my decision** and **Payroll final**.
2. When the Owner submits a request or appears in an **Owner Payroll** sub-batch, Multi-Admin policy requires you (as Co-Admin) to act as the independent approver so the Owner never self-approves.
3. Open item details to inspect amounts, line items, and **SLA** (*Service Level Agreement*) status.
4. Enter **Decision Notes** (mandatory when rejecting or requesting changes), enter your personal **Online PIN** if prompted (e.g., *Period Reopen*), and click **Approve**, **Request Changes**, or **Reject**.
   - For escalated **AR Verification** (`AR_VERIFICATION`), review the open invoice balance and any Credit Notes; enable **Allow Overpayment** confirmation when the transfer exceeds remaining AR (surplus posts to `2115`).
   - For **Customer Refund** (`CUSTOMER_REFUND`), items are excluded from **Bulk Approve** (individual review required) and a Deputy can only decide them if granted **Bank Settlement** permission.

### Manage Branch Teams, Transfers & Deputy Approver
1. Open **Workspace → Members** (`/workspace/members`) and click **Add Member** to add branch staff via **Work Email** or **Direct Staff ID** (Cashier & Warehouse Staff only).
2. To transfer an operational staff member, click `...` → **Move**, confirm no open POS shifts exist, pick **Destination Branch**, and enter your personal **Online PIN**.
3. To deactivate branch staff, click **Deactivate** in the row menu (the system checks for open POS shifts and unpaid *shortage claims*).
4. Under **Deputy Approver**, appoint a trusted branch member as a temporary approval substitute using your **Online PIN**.

### Manage Branches, Custom Roles, Controls & Audits
- **Units & Branches** (`/workspace/units`): add or edit business units and branches within plan quotas (including toggling **Active Add-on Modules** per branch) and update company branding.
- **Roles & Permissions** (`/workspace/roles`): duplicate built-in branch roles into *Custom Roles* (Trial, Business, Enterprise) and tailor permissions without breaking the 9 SoD Task Markers.
- **Controls & SoD** (`/workspace/controls`): tighten approval limits immediately, or loosen limits/SLAs when your personal **2FA** is active, the workspace **Auditor Email** is `VERIFIED`, no 24-hour cooling period is active, and you enter your **Online PIN**.
- **Activity Log** (`/workspace/activity-log`): audit workspace events and export CSV (Trial, Business, and Enterprise plans).
- **Dashboard & Settings**: set monthly branch targets via **Set Monthly Sales Target**, arrange widgets via **Customize** (`/dashboard`), or update your personal email/phone and **Quick Navigation** shortcuts under `/profile/security`.

### Disburse Payroll & Monitor Subscription Health
- Open **HR & Payroll → Payroll Runs** (`/hr/payroll`) to `Disburse` payroll batches with final approval.
- Check **Workspace → Billing** (`/workspace/billing`) regularly to track remaining branch/unit/POS quotas and keep the workspace out of **Grace Period** or **Read-Only**.

---

## Handoffs with Other Roles

- **Upstream (Before You):**
  - **Tenant Admin (Owner)** invites you as Co-Admin, or submits **Owner Payroll** requiring your independent approval.
  - **Branch Manager** escalates branch transactions exceeding *Manager Limit* or branch SLA.
  - **HR & Payroll** & **Branch Accountant** prepare and verify payroll batches before **Payroll final**, and **Branch Accountant** submits escalated **AR Verification** and **Customer Refund** requests to the Approval Inbox.
- **Downstream (After You):**
  - **Purchasing Staff**, **Sales Staff**, **Warehouse Staff**, and **Branch Accountant** process approved operational documents (including **3-way match**, **AP Payments / `1125` credit**, and **Debit Note** return dispatches or GL adjustments).
  - Every approval and configuration change you make logs automatically to **Activity Log** for the **Owner** and external auditors.

---

## Why Can't I…?

- **Q:** Why can't I edit the email, phone number, or role of the **Owner (Primary Tenant Admin)** in **Members**?
  **A:** The system protects the **Primary Tenant Admin (`TENANT_ADMIN`)** account from modification by Co-Admins. Only the Owner can update their own email and contact details, and the Primary Tenant Admin role stays locked in the member table.

- **Q:** Why can't I change my own role or transfer/deactivate fellow admins in **Members**?
  **A:** To prevent accidental admin lockouts, **Edit Roles** is disabled on your own row, and **Move** and **Deactivate** are hidden for `Tenant Admin` and `Co-Admin` accounts (since admins span the whole organization rather than a single branch).

- **Q:** Why did adjusting approval limits, transferring staff, or approving **Period Reopen** fail when I first became Co-Admin?
  **A:** Those actions verify your own **Online PIN** and **2FA** status—not the Owner's. Open bottom-left **Settings** (`/profile/security`), enable **2FA (TOTP)** under **Password & 2FA**, and set your personal **Tenant Admin Online PIN** under **POS & Online PINs**.

- **Q:** Why is **OPERATIONS** marked **View Only**, blocking me from creating POs or Journals?
  **A:** Under **STRICT** SoD outside Trial, all admin accounts (`Tenant Admin` and `Co-Admin`) are locked to *View Only* on operational modules to preserve maker-checker separation. Branch staff or the **Branch Manager** create transactions.

- **Q:** Why can't I appoint another Co-Admin or a Cashier-only account as **Deputy Approver**?
  **A:** **Deputy Approver** delegation is restricted to operational branch staff (such as Branch Manager or branch back-office staff). Tenant-level admins (`Tenant Admin` / `Co-Admin`) and Cashier-only accounts are excluded.

---

## Tips & Common Pitfalls

- **Set up your 2FA and personal Online PIN immediately after first sign-in:** without both, you cannot approve *Period Reopen*, loosen *Approval Rules*, transfer branch staff, or appoint a Deputy.
- **Watch out for the 24-Hour High-Risk Cooling Period:** resetting `Online PIN` (by you or the Owner) triggers a workspace-wide **24-hour** freeze on high-risk actions. Always use **Change (No Cooling)** if you remember your old PIN.
- **Coordinate queues with the Owner:** because your **Needs my decision** tab shows the same escalations as the Owner's, agree on review coverage to avoid edit conflicts on the same submission.

---

← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
