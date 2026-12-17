# FAQ: Why Can't I…?

This page answers the most common questions about JapraERP—especially disabled buttons, hidden menus, and permission blocks. Most restrictions enforce data security and Segregation of Duties (**SoD**) by design.

---

## 1. Menus & Visibility

### Q: Why don't the *Invoices* and *Receipts* menus appear on my Sales Staff account?
**A:** By design. Under SoD, **Sales Staff** create **Quotations** and **Sales Orders**, while the **Branch Accountant** (or **Branch Manager**) issues **Sales Invoices**, records **Receipts / Deposits (DP)**, applies customer credits, requests **Customer Refunds**, and verifies receivables. Ask your branch Finance/Accountant team to bill approved Sales Orders and record collections.

### Q: Why doesn't *Goods Received* (GRN) appear on a Purchasing Staff account?
**A:** By design. Whoever orders goods from a supplier (**Purchasing**) cannot also record physical receipt. **Warehouse Staff** (or the Branch Manager if the branch has no dedicated warehouse staff) record **Goods Received**.

### Q: Why is *Branch Transfer* missing from the *Inventory* menu?
**A:** Two reasons:
1. Your workspace is on the **Trial** plan—inter-branch transfers stay hidden during Trial.
2. Your role is not **Tenant Admin**, **Co-Admin**, **Branch Manager**, or **Warehouse Staff**.

### Q: Why are *Inventory* and *Goods Received* completely missing from my workspace?
**A:** Check your branch **Business Unit** type under **Workspace → Units & Branches**. Service units (**Services** or **Agency**) that track no physical stock hide Inventory and GRN menus automatically.

### Q: Why don't *Manufacturing*, *Projects*, *CRM*, *Assets*, or *Sales Channels* appear?
**A:** These are **add-on modules**:
- A module appears only after the Owner or Co-Admin **enables** it for that branch.
- On the **Basic** plan, all add-ons except **Point of Sale** remain locked (Owners see an **Upgrade** badge linking to Billing).

### Q: Why do I see a *View Only* badge in the sidebar (Owner / Co-Admin only)?
**A:** Under the **Strict** SoD profile, Owners and Co-Admins act as reviewers and final approvers rather than daily branch operators, so operational menus display *View Only*. If you must act as a temporary branch operator (or are testing in **Trial**), follow the steps in [01-owner-tenant-admin.md](01-owner-tenant-admin.md).

### Q: Where can I view Inventory Valuation, Stock Aging, and Cash Flow reports with CSV/PDF export?
**A:**
- For inventory valuation & aging: open **Inventory → Valuation & Aging** (`/inventory/reports`) for *Moving Average* reconciliation against GL COA **`1130`** (**Export CSV** & **Export PDF**) and the **Stock Aging / Dead Stock** tab (**Export CSV**).
- For financial statements: open **Finance → Financial Reports** (`/finance/reports`) for **Trial Balance**, **Profit & Loss**, **Balance Sheet**, and **Cash Flow** with **Export CSV** and **Export PDF**.

---

## 2. Approvals & Segregation of Duties (SoD)

### Q: Why can't I approve a document I created myself?
**A:** The system blocks **Self-Approval** (`You cannot approve, verify, receive, or pay a transaction you created yourself`). Submit the document to your **Branch Manager** or **Owner / Co-Admin**.

### Q: Why don't *Stock Opname* or *Stock Adjustment* submissions change stock immediately without approval?
**A:** Both **Stock Opname** and **Stock Adjustments** (`DAMAGED`, `EXPIRED`, `SHRINKAGE`, `INTERNAL_USE`, `SAMPLE`, `FOUND`) update physical stock alongside GL asset account **`1130`** and expense/variance accounts. Submissions must pass **Approval Inbox** review (**Branch Manager** or **Owner / Co-Admin**) before stock and GL entries post.

### Q: I'm a Branch Manager—why did this document escalate to the Owner instead of letting me approve it?
**A:** Usually for one of three reasons:
1. **You created the document**—the system escalates self-submitted items to the Owner.
2. **The amount exceeds your `Manager Limit`** set by the Owner in **Workspace → Controls & SoD**.
3. **Your branch has no other independent Branch Manager** to review your submission.

### Q: Why can't I edit a transaction after submitting it?
**A:** Once **Submitted**, a document locks so the reviewer approves the exact version you sent. To make changes:
- Ask the approver to click **Request Changes** with notes, then edit and click **Resubmit**; or
- If the document is still in **Draft**, edit or cancel it directly.

### Q: I'm assigned as a *Deputy Approver*—why can't I approve this transaction?
**A:** Conflict of Interest (**COI**) rules restrict Deputies:
- You cannot approve transactions you created or transactions from your own **home branch**.
- By default, **Payroll Final** and **Bank Settlement** execution remain locked for Deputies unless explicitly granted by the Owner—and even then, **Executive** and **Owner Payroll** sub-batches remain restricted to Owner/Co-Admin.

### Q: Why does a solo Owner need an *Auditor Email* to approve certain transactions?
**A:** When a company has only one Admin (no Co-Admin) and the Owner executes a **Single-Owner Override**, the system requires a verified **Secondary Oversight / Auditor Email** so a second party retains visibility over every override.

### Q: A customer transferred the full invoice amount after a Credit Note already lowered the balance—why does the system ask for confirmation and where does the excess go?
**A:** The system guards against silent typos. When the overpayment is genuine, enable **Allow Overpayment**: the open AR (`1120`) settles cleanly to zero and the surplus automatically enters **2115 Customer Credit Liability (Customer Credit Balance)**. The **Accountant** can then apply that balance to future invoices (**Apply Customer Credit**, FIFO) or submit a **Customer Refund** back to the customer's bank.

### Q: Why can't *Customer Refunds* (`RFD-...`) be *Bulk Approved* (or approved by a standard Deputy)?
**A:** Because a **Customer Refund** disburses actual cash out of **Cash/Bank** (`2115` → Bank). For treasury protection, refunds require individual review (excluded from *Bulk Approve*), and a **Deputy Approver** can only decide them if the Owner explicitly granted **Bank Settlement** permission.

### Q: How do I record a Customer Down Payment / Deposit (DP) before an invoice exists, or 1 bank transfer covering multiple invoices?
**A:** Sign in as **Branch Accountant** (holding `sales.verify_ar`) and open **Sales → Receipts → Record Receipt / Deposit** (`/sales/receipts/create`):
- For multiple invoices at once: choose the customer, enter the total bank receipt, and allocate across open invoices (or click **Auto-Allocate FIFO**).
- For advance payments before invoicing: choose **Customer Deposit (DP)** mode (optionally linked to an active **Sales Order**) so the funds immediately add to the customer's **2115 Credit Balance**.

### Q: How do I pay multiple Supplier Bills in one transfer, record a PO Deposit (DP) to a supplier, or apply `1125` Supplier Credit?
**A:** Sign in as **Branch Accountant** (or an authorized approver) and open **Purchasing → AP Payments → Record AP Payment / Supplier Deposit** (`/purchasing/payments/create`):
- For paying multiple open bills in one transfer: choose the **Supplier**, select the **Cash/Bank** account, and allocate across open bills (or click **Auto-Allocate FIFO**).
- For pre-bill supplier advances: choose **Supplier Deposit (DP)** mode (optionally linked to an active **PO**) so funds enter **Supplier Credit Receivable (`1125`)**.
- To offset `1125` credits (from PO deposits, overpayments, or Debit Notes) onto open bills, click **Apply Credit to Bill** at `/purchasing/suppliers/[id]` or **Apply Credit** at `/purchasing/bills/[id]`.

### Q: Why can't Purchasing Staff click *Dispatch Return* or *Post Adjustment* on a Purchase Debit Note?
**A:** Under **SoD**, **Purchasing Staff** only drafts and submits the Debit Note to the Approval Inbox. Physical stock return shipment (**Dispatch Return**) is restricted to **Warehouse Staff** (or Branch Manager), while posting the AP / `1125` GL adjustment (**Post Adjustment**) belongs to the **Branch Accountant**.

---

## 3. Security, PINs & Accounting Period Reopen

### Q: Why did I fail to reopen an accounting period (*Period Reopen*) or run another high-risk action?
**A:** High-risk actions (such as **Accounting Period Reopen**) enforce multiple security checks:
1. Only an **Owner / Co-Admin** with **2FA (TOTP)** enabled (configured at `/profile/security`) can run them.
2. You must enter a valid **Online PIN**.
3. Your account cannot be inside a **24-hour PIN reset cooling period**.
4. If only one Admin is active, an **Auditor Email** must be configured with **VERIFIED** status.

### Q: Why is there a 24-hour delay after resetting a PIN?
**A:** That is the **PIN Cooling Period** safeguard. After every PIN reset, high-risk actions pause for 24 hours to block abuse if an account was compromised.

---

## 4. Sign-In, Branches & POS Cashier

### Q: Warehouse or cashier staff have no work email—how do they sign in?
**A:** **Warehouse Staff** and **POS Cashier** roles sign in without email using **Tenant Slug**, **Staff ID**, and **Password** or **POS PIN** (for cashiers). See [00-mulai-di-sini.md](00-mulai-di-sini.md) for full details.

### Q: Why can't I view data from other branches?
**A:** Branch-level roles (Branch Manager, Accountant, Sales, Purchasing, Warehouse, HR, Project, Cashier) access only their **assigned branch**. Opening another branch's document URL returns an access denial. Only **Owner**, **Co-Admin**, and **Deputy** (within scope) hold cross-branch access.

### Q: Why can't a cashier void or refund a transaction on POS?
**A:** Voiding or refunding a POS transaction requires the **6-digit Manager PIN** of that branch's Branch Manager.

### Q: Why did all Add/Edit/Approve buttons suddenly disable, leaving everything view-only?
**A:** Check the status card at the bottom left of the sidebar:
- **Payment overdue / Grace Period:** an invoice is past due; the Owner must pay in **Workspace → Billing** before the workspace enters Read-Only mode.
- **Subscription suspended (Read-Only):** the grace period expired; all edits and approvals are disabled, leaving only view and report export access.
- **Account hard-suspended:** operations are paused; only the Owner can access recovery pages (**Billing**, **Units & Branches**, **POS Backup & Quarantine**, **Account Security**).

---

← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
