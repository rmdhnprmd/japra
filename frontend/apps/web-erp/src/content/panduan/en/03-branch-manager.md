# Branch Manager

## 1. Who You Are

You lead operations at a single branch. You decide **Approval Level 1** transactions (within the **Manager Limit**) and oversee sales, purchasing, warehouse stock, and branch staff schedules, attendance, and leave. When the **Point of Sale (POS)** module is active, you also supervise cashiers—pairing devices, force-closing shifts, authorizing voids with a 6-digit PIN, and reviewing offline anomalies.

> [!NOTE]
> These permissions reflect the **default** configuration. The Owner (**Tenant Admin**) or Co-Admin can adjust your role permissions anytime in **Workspace → Roles & Permissions**. You belong to **one branch** (`1 Account = 1 Branch`) unless the Owner temporarily assigns you as a **Deputy Approver**.

---

## 2. How to Sign In

1. Open the web ERP at `/login` and select the **Email Sign-In** tab.
2. Enter your work email and password, then complete **2FA/MFA** verification (6-digit code from your authenticator app) if prompted.
3. Once signed in, you operate within your branch scope. If you are an active **Deputy Approver**, the branch switcher at the top of the sidebar (**Cross-Branch Context (Read-Only)**) appears so you can view other branches.
4. Go to `/profile/security`, open the **POS & Online PINs** tab, and set your **6-digit Manager POS PIN** (required to pair POS terminals, authorize voids, and reset non-email staff credentials). If the system requires a digital signature, complete the **Digital Signature** tab as well.

> [!TIP]
> Your workspace subscription status affects access: during a **Grace Period**, all operations continue normally; during **Suspended (Read-Only)**, you can view or export data and **Reject** or **Request Changes** on approvals, while **Approve** and new document creation are locked; during **Hard-Suspended**, all branch operations pause until the Owner settles the invoice.

---

## 3. Menus You See

The left sidebar adapts to the modules active at your branch (*DDNS*). Below is the default menu list for a Branch Manager:

| Menu | Sub-menu | Purpose |
| --- | --- | --- |
| **Approvals** | **Pending (Branch)**, **Escalated**, **My Submissions**, **History** *(plus **Needs my decision** when acting as Deputy)* | Decide Level 1 branch approvals, track transactions escalated to the Owner, and submit or track your own documents |
| **Dashboard** | — | Monitor daily branch performance (sales, monthly target via **Set Monthly Sales Target**, cash, stock, and work queues), customize bento widgets (**Customize**), and export reports |
| **Sales** | **Quotations**, **Sales Orders**, **Invoices** *(view-only)*, **Receipts** *(view-only)*, **Credit Notes**, **Customers** | Create quotations, sales orders (SO), and draft credit notes, manage B2B customer records, and view invoices, customer receipts/deposits, and credit balances |
| **Purchasing** | **Requisitions**, **RFQs & Quotes**, **Purchase Orders**, **Goods Received** *(if Inventory is active)*, **Supplier Bills**, **AP Payments**, **Debit Notes**, **Suppliers** | Create/review **PRs**, **RFQs**, and **POs**, record **GRNs** or physical **Debit Note** returns (**Dispatch Return**), monitor supplier bills, AP payments, and `1125` credits, and manage the supplier directory |
| **Inventory** *(if the unit/branch has Inventory active)* | **Products**, **Stock Movements**, **Stock Opname**, **Stock Adjustments**, **Replenishment**, **Valuation & Aging**, **Branch Transfer** *(hidden on Trial)*, **Batch, Expiry & Bins** | Manage product catalogs (archive/restore & SKU detail), stock movements & DO tracking, physical counts (*Stock Opname*), reason-coded *Stock Adjustments*, *Replenishment* (Draft PR/Transfer), *Valuation & Aging* reports, branch transfers, and batches/expiry dates |
| **Finance** | **Accounts Payable**, **Cash & Bank**, **Journal Entries**, **Chart of Accounts**, **Accounting Periods**, **Financial Reports**, **Multi-Currency & Consolidation** | **View-only** access to financial reports, accounts payable (AP), cash/bank accounts, and branch journals |
| **HR & Payroll** | **Staff & Compensation**, **Attendance**, **Work Shifts**, **Leave Requests** *(plus **Payroll Runs** only if the branch has no HR or Accountant staff)* | Manage branch staff profiles (salaries remain hidden), reset non-email staff passwords or PINs, record attendance, schedule shifts, and approve leave |
| **Point of Sale** *(Add-on)* | **Terminals & Cover Shift**, **Closing & Z-Reports**, **Sync Resolution Center**, **Quarantined Batches**, **Void, Refund & Anomaly** | Pair POS tablets, open a **Cover Shift**, force-close cashier shifts, review Z-Reports (cashier shift-closing reports), resolve sync failures, import offline backups, and audit anomalies |
| **Manufacturing** *(Add-on, Business+ plans)* | — | View production recipes (*BOM*) and manage *Work Orders* |
| **Projects & Timesheets** *(Add-on, Business+ plans)* | **Projects**, **Timesheets** | Manage branch projects, milestones, and *timesheets* |
| **CRM & Loyalty** *(Add-on, Business+ plans)* | — | Manage *leads*, vouchers, and customer loyalty programs |
| **Asset & Maintenance** *(Add-on, Business+ plans)* | — | Manage physical branch assets and maintenance schedules |
| **Sales Channels** *(Add-on, Business+ plans)* | — | View and manage orders from *marketplace* channels |

*(Branch Managers do not see the **Workspace** menu group—branch settings, users, roles, SoD profiles, billing, and the Activity Log are exclusive to Owners and Co-Admins.)*

---

## 4. Core Workflows

### 4.1 Level 1 Approvals & Escalation to Owner

JapraERP enforces **SoD** (*Segregation of Duties*—separating transaction makers from checkers/approvers). Documents within the **Manager Limit** (default Rp 10,000,000 per transaction, or presets of Rp 5 million / Rp 10 million / Rp 25 million configured by the Owner in **Workspace → Controls & SoD**) enter your queue.

1. Open **Approvals → Pending (Branch)** (`/approvals?tab=pending`).
2. Use the quick filter tabs (**All**, **Overdue**, **Bulk Eligible**, **Tier 1**) or the search box to find a document.
3. Click a document row to open the detail panel and review the summary, transaction value, and document history.
4. Choose a decision under **Decision**:
   - **Approve**: approves the document if its value stays within the branch **Manager Limit** and you did not create it.
   - **Request Changes**: returns the document to the maker for revision (requires **Decision Notes**).
   - **Reject**: rejects the document permanently (requires **Decision Notes**).
5. **Bulk Approve**: select multiple rows in the table and click **Bulk Approve** at the top right. This processes only items that meet the low-risk eligibility rules (value at most **10% of the Manager Limit**, not *Payroll final*, not *Period reopen*, not **Customer Credit Refund (`CUSTOMER_REFUND`)**, no anomaly flags, and not a *Single-Owner Override*).
   - **Customer Refund (`CUSTOMER_REFUND`):** as Tier 1 branch approver, you decide customer `2115` credit refund requests submitted by the **Accountant** up to your **Manager Limit** (provided you are not the requester). These items always require individual review.
6. **Automatic escalation to Owner**: if a transaction exceeds the **Manager Limit** (including when the Owner lowers the limit while a document is waiting), the system routes it to Tier 2 (**Escalated**, `/approvals?tab=escalated`) for decision by the Owner, Co-Admin, or **Deputy Approver**.

### 4.2 Supervising Branch Operations (Sales, Purchasing, Inventory, & HR)

1. **Sales**:
   - In **Sales → Quotations** or **Sales → Sales Orders**, create or review quotations and sales orders, and manage B2B customers in **Sales → Customers**.
   - To cancel or adjust receivables, create a draft in **Sales → Credit Notes**. When a Credit Note is posted on an already-paid invoice, any surplus automatically feeds **Customer Credit Balance (`2115`)**. Issuing **Invoices**, recording multi-invoice receipts/DP (**Receipts**), **Apply Customer Credit**, and requesting **Customer Refunds** belong to the **Accountant** (BM fallback on single-invoice AR verification / Apply Credit applies only when no active Accountant exists at the branch and within the **Manager Limit**).
2. **Purchasing**:
   - In **Purchasing → Requisitions**, **RFQs & Quotes**, or **Purchase Orders**, review or create PRs, RFQs, and draft POs (`/purchasing/orders/create`) and click **Submit for Approval**. Under SoD rules, you cannot approve a PR, PO, or **Debit Note** you created—the Owner or another independent approver must decide it.
   - Once goods arrive from the supplier, you (or Warehouse Staff) record physical receipt in **Purchasing → Goods Received** (`/purchasing/grn/create`), or click **Dispatch Return** on approved **Debit Notes** (`/purchasing/debit-notes`).
   - For multi-bill disbursements or **DP PO (`1125`)** advances, you can also monitor or process **AP Payments** (`/purchasing/payments`) within SoD rules.
3. **Inventory**:
   - Manage product masters (including `/inventory/products/[id]`, **Archive Product**, and **Restore**), multi-unit conversions, and print/download PDFs for DOs, Opnames, Adjustments, and Transfers.
   - Run periodic physical counts in **Inventory → Stock Opname**: click **Start Opname**, enter counted quantities, and click **Submit for approval** (or print PDF / **Cancel opname** while `IN_PROGRESS`).
   - For reason-coded stock write-offs or surpluses (*Damaged / Broken*, *Expired / Spoilage*, *Shrinkage / Loss*, *Internal Use*, *Marketing / Sample*, *Found / Surplus*), open **Inventory → Stock Adjustments** (`/inventory/adjustments/create`), save or submit directly to **Approval Inbox** (or approve warehouse staff submissions within *Manager Limit* to post GL entries automatically).
   - Monitor SKUs below reorder points in **Inventory → Replenishment** (`/inventory/replenishment`) and generate **Draft PR** or **Draft Transfer** in one click, and inspect GL `1130` valuation & dead stock in **Inventory → Valuation & Aging** (`/inventory/reports`).
   - To send or receive stock between branches (unavailable on Trial plans), use **Inventory → Branch Transfer** (`/inventory/transfers/create`).
   - On `/dashboard`, use **Set Monthly Sales Target** on the monthly target widget to set branch sales targets and **Customize** to arrange dashboard widgets and Quick Access.
4. **Branch HR (Schedules, Attendance, & Leave)**:
   - In **HR & Payroll → Staff & Compensation** (`/hr/staff`), click **Add Employee** to create operational profiles for branch staff. Salary figures, bank accounts, and allowances remain hidden from Branch Managers (*Branch Manager Privacy Mode*).
   - In **HR & Payroll → Work Shifts** (`/hr/shifts`), set weekly shift schedules for branch staff.
   - In **HR & Payroll → Attendance** (`/hr/attendance`), record daily attendance and verify overtime before payroll runs.
   - In **HR & Payroll → Leave Requests** (`/hr/leave`), review staff leave requests and click **Approve** or **Reject**.
   - *Payroll exception*: **Payroll Runs** (`/hr/payroll`) is locked for Branch Managers whenever the branch has active HR or Accountant staff. If the branch has neither, you receive emergency access to create a payroll *draft*, while verification and disbursement stay locked to the Accountant and Owner.

### 4.3 Point of Sale (POS) Supervisor

If the **Point of Sale** add-on is active, open **Point of Sale** (`/pos`) to manage terminals, shifts, and cashier reconciliations:

1. **Pairing a New POS Terminal (`Devices & Handoff`, `/pos`)**:
   - Open the pairing screen on the cashier tablet/browser (`web-pos`), or complete **Pair New POS Terminal** on the **Devices & Handoff** tab with **Terminal Name**, **Device Fingerprint**, **ECDSA P-256 Public Key**, and your 6-digit **Manager POS PIN**, then click **Pair New Device**.
   - Save the 16-character **EOEK** (*Emergency Offline Export Key*) shown for emergency backup exports if a device stays offline for more than 7 days. Click **Rotate EOEK** on the terminal card whenever you need a new key.
   - To open the cashier app directly from ERP with a 60-second session, click **Launch Cashier Terminal (PWA)**.
2. **Force-Closing a Cashier Shift (**Force Close Shift**)**:
   - When a cashier forgets to close a register or is unavailable, open the terminal card with an active *Open Shift* on the **Devices & Handoff** tab and click **Force Close Shift**.
   - Enter **Counted physical cash (Rp)**, select the variance handling (**Post Variance to Expense / Overage** or **Cashier Receivable (PP 36/2021)**), fill in **Force-close notes**, and click **Confirm Force Close**.
3. **Running a *Cover Shift* (Covering for a Cashier)**:
   - Sign in to `web-pos`, open **Shift & Kas Laci** (`/pos/shift`), enter **Modal Awal Laci Kas (Rp)** (opening drawer cash), check **Aktifkan Cover Shift Manajer (Maks. 12 Jam)**, enter **Alasan Cover Shift**, and click **Buka Register**.
   - *Cover Shift SoD rules*: a *Cover Shift* expires automatically after **12 hours**. You **cannot** authorize a **Void** for receipts from your own *Cover Shift*, and you **cannot** run **Force Close Shift** on your own *Cover Shift* (the Owner must resolve any cash variance or force-close).
4. **Handling Voids, Refunds, & Offline Anomalies (`Anomalies & QRIS`, `/pos?tab=anomalies`)**:
   - **Same-Shift Void**: cashiers enter your 6-digit **Manager POS PIN** directly on the POS terminal (`web-pos`) to void a receipt during an open shift.
   - **Cross-Shift Refund**: refunds for closed shifts are requested from the **Shifts, Receipts & Refunds** tab (**Request Refund**) or from `web-pos` and enter the Owner's Tier 2 approval queue.
   - **Anomaly Audit**: on the **Anomalies & QRIS** tab, review anomaly logs (offline price/discount mismatches, two-way QRIS conflicts, or device clock tampering). Enter investigation notes and select a resolution: **Accept as Promo / Price Expense**, **Deduct Salary / Cashier Receivable (PP 36/2021)**, **Refund Overpayment / Duplicate QRIS**, or **Void / Correct Cash Entry**.
5. **Sync Resolution & Quarantine (`Sync Resolution` & `Quarantine & Opname`)**:
   - On **Sync Resolution** (`/pos?tab=sync`), resolve offline receipts that failed master-data validation.
   - On **Quarantine & Opname** (`/pos?tab=quarantine`), upload a `.japra-pos-backup` file if a device fails online sync, and review *Stock Opname* variances that conflict with offline cashier sales.

### 4.4 Resetting Non-Email Staff Credentials (Cashiers & Warehouse Staff)

POS Cashiers and Warehouse Staff without a work email sign in using their **Staff ID** and a password or **6-digit POS PIN**. If a staff member forgets their credentials:

1. Open **HR & Payroll → Staff & Compensation** (`/hr/staff`).
2. Locate the non-email staff row and open the credential reset action to display the **Reset Non-Email Staff Credentials** modal.
3. Enter **New Temporary Password (optional)** (at least 8 characters) and/or **New 6-Digit POS PIN (optional)** (weak PINs like `123456` or repeated digits are rejected automatically).
4. Enter your **6-digit Branch Manager POS PIN** in **Verify Branch Manager 6-Digit POS PIN**.
5. Click **Reset & Revoke Sessions**. All active sessions for that staff member are revoked immediately, the Owner receives an automatic security alert, and the staff member must change credentials on next sign-in.

### 4.5 Deputy Approver Role & "Acting as BM" Mode

- **Deputy Approver (Delegated by Owner)**: When the Owner assigns you as a *Deputy Approver* for a set period (configured in **Workspace → Controls & SoD**), you gain read access to other branches and the **Needs my decision** tab in **Approvals** for Tier 2 escalations. The **Conflict of Interest Guard** still applies: as Deputy, you **cannot** decide documents you created or documents from your own **home branch**, cannot decide *Executive/Owner* payroll sub-batches (or *Payroll final* unless the Owner explicitly enables it), and cannot decide **AP Settlements** or **Customer Refunds (`CUSTOMER_REFUND`)** unless the Owner checks the **Bank Settlement** permission.
- **Acting as Branch Manager (Owner Mode)**: This mode belongs exclusively to the **Owner** (under the *Light SoD* profile) when filling in as Branch Manager for a branch without a BM or during an emergency. As Branch Manager, you do not activate this mode yourself.

---

## 5. Handoffs with Other Roles

- **Upstream (before you)**:
  - **Sales Staff**, **Purchasing Staff**, **Warehouse Staff**, and **HR & Payroll** submit transactions (**PRs**, **POs**, **Debit Notes**, *Stock Opname*, *Stock Adjustment*, schedules/overtime, approval requests) that arrive in **Approvals → Pending (Branch)**.
  - **POS Cashiers** run daily shifts and request your **Manager POS PIN** for voids or offline clock calibration.
- **Downstream (after you)**:
  - Transactions exceeding the **Manager Limit** (or *Cover Shifts* with cash variances) escalate to the **Owner / Co-Admin** (or cross-branch **Deputy Approver**) in Tier 2.
  - Approved POs and recorded GRNs go to the **Accountant** for **3-Way Match** (matching PO, GRN, and supplier bill) and payment.
  - **Stock Opname** counts and POS anomaly audits inform stock adjustments and accounting journals posted by the **Accountant**.

---

## 6. Why Can't I…?

**Q: Why can't I approve a PO or document that I created?**
A: Under **SoD** (*Segregation of Duties*), the maker of a document cannot approve it. Route it to the **Owner** (or a **Co-Admin** / cross-branch **Deputy Approver**).

**Q: Why is the Approve button locked on an item in the Escalated tab with "Tier 2 Authority Required"?**
A: The transaction exceeds the branch **Manager Limit** (or is a Tier 2-only document such as *Payroll final* or reopening an accounting period). Only the **Owner**, **Co-Admin**, or a cross-branch **Deputy Approver** can decide Tier 2 items.

**Q: Why can't I view staff salaries in HR & Payroll → Staff & Compensation, or see Payroll Runs?**
A: Salary amounts, bank accounts, and allowances are hidden by *Branch Manager Privacy Mode* because **HR & Payroll** and **Accountant** manage compensation. **Payroll Runs** also stays hidden whenever your branch has active HR or Accountant staff.

**Q: Why can't I issue Sales Invoices, verify 3-Way Match, or post Finance journals?**
A: Billing (**Sales → Invoices**), **AR/AP** verification, **3-Way Match**, bill disbursements, and period locking belong to the **Accountant** (and the Owner in specific cases) to preserve accounting independence.

**Q: Why can't I Force Decommission a lost POS device or remove members/branches?**
A: **Force Decommission** for lost POS devices and the entire **Workspace** menu (branches, members, roles, approval limits, and billing) are restricted to the **Owner (Tenant Admin)** and **Co-Admin**.

**Q: Why am I blocked from deciding an escalation from my own branch even when acting as Deputy Approver?**
A: The *Deputy Conflict of Interest Guard* restricts Deputies to Tier 2 escalations from **other branches**—never their own *home branch* and never documents they created.

**Q: Why are Force Close Shift and Void blocked on my own Cover Shift?**
A: When you open a **Cover Shift** as a temporary cashier, SoD rules bar you from running **Force Close Shift** or authorizing **Same-Shift Void** on your own *Cover Shift* transactions. Ask the **Owner** to resolve them.

---

## 7. Tips & Common Mistakes

- **Set your Manager POS PIN right after first sign-in**: without a 6-digit POS PIN at `/profile/security`, you cannot pair new POS terminals, authorize cashier voids, or reset non-email staff credentials.
- **Never share your Manager POS PIN with cashiers**: every void authorization and clock calibration records your user ID in the security audit log.
- **Check *Bulk Approve* eligibility**: only low-risk transactions up to 10% of the **Manager Limit** qualify for *Bulk Approve*; flagged or higher-value items require individual review.
- **Check `Sync Resolution` and `Quarantine & Opname` at end of day**: clear any stuck offline receipts so warehouse stock and daily branch reports stay accurate.
- **Save the EOEK when pairing devices**: store the 16-character EOEK safely so the branch can still export `.japra-pos-backup` files during extended internet outages.

---

← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
