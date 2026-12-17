# Branch Accountant

## 1. Who You Are

You manage bookkeeping, financial transaction verification, cash and bank reconciliation, and accounting period closing for your assigned branch. Under **SoD** (*Segregation of Duties*—ensuring no single person can create, approve, and pay the same transaction), you serve as the independent checker, journal recorder, and authorized biller and disburser.

> [!NOTE]
> The business owner (**Tenant Admin** / **Co-Admin**) can customize role permissions in **Workspace → Roles & Permissions**. This guide describes the **default** permissions for Branch Accountant.

---

## 2. How to Sign In

1. Open the workspace login page (`app.japra.com/login`).
2. Select the **Email Sign-In** tab (Accountants sign in with a work email, not a Staff ID).
3. Sign in using:
   - Your **Work email** and **Password**, then click **Sign In to Workspace**; or
   - The SSO button if your company enables it.
4. If two-factor authentication (**2FA/MFA**) is required, enter the 6-digit code from your authenticator app.
5. You land directly on your branch **Dashboard** (`/dashboard`).

---

## 3. Menus You See

Sidebar menus adjust automatically to your branch and active workspace add-ons.

| Menu | Sub-menu | Purpose |
| --- | --- | --- |
| **My Submissions** | **Active**, **History** | Track your submissions awaiting manager approval (such as Manual Journals or Opening Balances) at `/approvals`. |
| **Dashboard** | — | Summary of branch financial and operational metrics (`/dashboard`). |
| **Sales** | **Quotations** | View customer price quotations (`/sales/quotations`). |
| **Sales** | **Sales Orders** | View confirmed sales orders (**SO**) ready for invoicing (`/sales/orders`). |
| **Sales** | **Invoices** | Issue **Sales Invoices** and verify **AR** (*Accounts Receivable*) settlements (`/sales/invoices`). |
| **Sales** | **Receipts** | Record multi-invoice lump-sum customer receipts, **Customer Deposits (DP / Advance Payments)**, and track customer payment receipts (`/sales/receipts`). |
| **Sales** | **Credit Notes** | View and post approved Credit Notes (`/sales/credit-notes`). |
| **Sales** | **Customers** | View customers, monitor receivable balances and **Customer Credit Balance (`2115`)**, and request **Customer Refunds** (`/sales/customers`). |
| **Purchasing** | **Requisitions** | View branch Purchase Requisitions (**PR**) *(read-only)* (`/purchasing/requisitions`). |
| **Purchasing** | **RFQs & Quotes** | View Requests for Quotation (**RFQ**) and vendor quote comparisons *(read-only)* (`/purchasing/rfqs`). |
| **Purchasing** | **Purchase Orders** | View **PO** (*Purchase Order*) records as the baseline for 3-way matching (`/purchasing/orders`). |
| **Purchasing** | **Goods Received** | View **GRN** (*Goods Received Note*) records as proof of physical delivery *(shown when Inventory is active at the branch)* (`/purchasing/grn`). |
| **Purchasing** | **Supplier Bills** | View supplier bills drafted by Purchasing and apply **`1125`** supplier credit (`/purchasing/bills`). |
| **Purchasing** | **AP Payments** | Record multi-bill AP disbursements and **Supplier Deposits (DP PO)** (`/purchasing/payments`). |
| **Purchasing** | **Debit Notes** | Post **Purchase Debit Note** GL adjustments (`Post Adjustment`) after approval and return dispatch (`/purchasing/debit-notes`). |
| **Purchasing** | **Suppliers** | View the supplier directory, beneficiary bank accounts, and **Supplier Overpayment & Credit Ledger (`1125`)** (`/purchasing/suppliers`). |
| **Inventory** *(if Inventory is active)* | **Products** | View product catalogs, branch stock, and *Moving Average* valuations (`/inventory/products`). |
| **Inventory** | **Stock Movements** | View the branch stock movement ledger (`/inventory/movements`). |
| **Inventory** | **Stock Opname** | View physical stock count (**Stock Opname**) sessions (`/inventory/opnames`). |
| **Inventory** | **Stock Adjustments** | View stock adjustment documents and their GL value impact (`/inventory/adjustments`). |
| **Inventory** | **Replenishment** | Monitor SKUs below reorder points and incoming PO/transfer supply (`/inventory/replenishment`). |
| **Inventory** | **Valuation & Aging** | Open inventory valuation reconciled against GL COA **`1130`** & stock aging/dead-stock reports with CSV/PDF export (`/inventory/reports`). |
| **Inventory** | **Batch, Expiry & Bins** | View batches, expiry dates, and bin locations (`/inventory/warehouse`). |
| **Finance** | **Accounts Payable** | Perform **3-way match** (*PO vs. GRN vs. Supplier Bill*) and pay supplier payables (**AP**) (`/finance/ap`). |
| **Finance** | **Cash & Bank** | Manage branch cash/bank accounts, run internal transfers between accounts, and reconcile bank statements (`/finance/cash-bank`). |
| **Finance** | **Journal Entries** | View **GL** (*General Ledger*) journals, create **Manual Journals**, export CSV/PDF, and post **Reversals** (`/finance/journals`). |
| **Finance** | **Chart of Accounts** | Manage the **COA** (*Chart of Accounts*) and submit **Opening Balances** (`/finance/coa`). |
| **Finance** | **Accounting Periods** | Close/lock accounting periods, file **Tax Amendments** (SPT Pembetulan), and resolve cashier **Shortage Claims** (`/finance/periods`). |
| **Finance** | **Financial Reports** | View and export (CSV/PDF) Trial Balance, Profit & Loss, Balance Sheet, and Cash Flow reports (`/finance/reports`). |
| **Finance** | **Multi-Currency & Consolidation** | Manage foreign currencies, sync **BI JISDOR** exchange rates, and run FX Gain/Loss revaluation (`/finance/currencies`). |
| **HR & Payroll** | **Payroll Runs** | Verify regular employee payroll batches before they enter the approval queue (`/hr/payroll`). |
| **Point of Sale** *(POS Add-on)* | **Closing & Z-Reports**, **Sync Resolution Center**, **Quarantined Batches** | View cashier closing reports (**Z-Report**), monitor POS sync status, reconcile quarantined offline batches, and resolve offline opname conflicts (`/pos`). |
| **Manufacturing** *(Add-on, non-Basic)* | — | View Bills of Materials (BOM) and Work Orders (read-only) (`/manufacturing`). |
| **Projects & Timesheets** *(Add-on, non-Basic)* | **Projects**, **Timesheets** | View project lists and timesheets (read-only) (`/projects`). |
| **Asset & Maintenance** *(Add-on, non-Basic)* | — | Verify monthly asset depreciation and disposal Net Book Value (`/assets`). |
| **Sales Channels** *(Add-on, non-Basic)* | — | Monitor marketplace orders and settlement queues (`/sales-channels`). |

---

## 4. Core Workflows

### Issuing Sales Invoices & Verifying AR

A **Sales Invoice** is the official bill to a customer; **AR** (*Accounts Receivable*) records customer payments against that invoice.

1. Open **Sales → Invoices** (`/sales/invoices`) and click create **Sales Invoice** (`/sales/invoices/create`).
2. Select a confirmed **Sales Order** as the source, or choose a customer to create a **Manual Invoice**.
3. Enter the **Due Date** and **Faktur Pajak** number if required.
4. Click **Save as Draft** to save without posting to the GL (`DRAFT`), or click **Issue Sales Invoice** to issue immediately (`ISSUED`—automatically posts Debit Receivable `1120`, Credit Sales, and Credit Output PPN to the GL).
5. You can issue a `DRAFT` later from the list via **Issue Invoice**, or cancel it via **Cancel Draft**.
6. To verify incoming customer payments on a single invoice:
   - Open an `ISSUED` or `PARTIALLY_PAID` invoice and select **Verify AR Settlement** (or open `/sales/invoices/[id]`).
   - Select the **Cash/Bank** account, enter the received amount, and fill in **Transfer / Bank Statement Ref**.
   - **If an Overpayment occurs:** if the transfer exceeds the remaining open balance (for instance, when a **Credit Note** reduced the balance after the customer transferred the full amount), the system displays an overpayment breakdown and requires explicit confirmation (**Allow Overpayment**). The exact open AR (`1120`) is settled while the surplus automatically posts to **2115 Customer Overpayment Liability (Customer Credit Balance)**.
   - Click **Confirm AR Receipt**.
   - **SoD rule:** If you created or issued the invoice, the AR confirmation button is locked (*SoD Maker Guard*). Click **Escalate to Tenant Admin** for supervisor verification, or ask another Accountant at the branch to verify it.

> [!TIP]
> When an approved **Credit Note** appears in **Sales → Credit Notes** (`/sales/credit-notes`), you can post it to the general ledger from that page. If the source invoice was already paid (partially or in full), any Credit Note surplus above the open balance automatically routes to **2115 Customer Credit Liability** instead of creating negative AR.

---

### Recording Multi-Invoice Receipts & Customer Deposits (DP)

Use **Sales → Receipts** (`/sales/receipts`) when a customer sends a single lump-sum transfer covering multiple invoices, or pays a **Customer Deposit (DP / Advance Payment)** before an invoice is issued.

1. Open **Sales → Receipts** (`/sales/receipts`) and click **Record Receipt / Deposit** (`/sales/receipts/create`). You can also open it directly from a **Sales Order** (**Record Deposit (DP)**) or **Customer Detail** (**Record Receipt / Deposit**).
2. Select the branch and **Customer**, then choose the recording mode:
   - **Invoice Settlement (Single or Multi-Invoice):** enter the cash/bank transfer received, then allocate it across one or multiple open invoices for that customer (you can click **Auto-Allocate FIFO** to distribute by oldest due date first). If the received amount exceeds total allocations, enable **Allow Overpayment** confirmation to route the surplus into **2115 Customer Credit Liability**. Strict SoD still applies if you created any of the selected invoices.
   - **Customer Deposit (DP):** record an advance payment before an invoice exists (optionally linked to an active **Sales Order**). The system posts **Debit Cash/Bank** and **Credit 2115 Customer Overpayment Liability**, immediately increasing the customer's available credit balance.
3. Enter the **Payment Date** and **Transfer / Bank Statement Ref**, review the live **GL** preview, and click **Confirm Receipt** (`RCV-...`).

---

### Managing Customer Credit Balance (2115), Apply Credit & Customer Refunds

Overpayments, post-paid Credit Note surpluses, and **Customer Deposits (DP)** flow into a unified **Customer Credit Balance (`2115`)** that can be applied to future invoices or refunded to the customer.

1. **Check Balance & Sources:** open **Sales → Customers → [Customer]** (`/sales/customers/[id]`) to view the **Customer Credit Balance (2115)** card showing available credit, amount reserved for pending refunds, credit sources (*Receipts*, *Deposits*, *Post-Paid CNs*), and application/refund history.
2. **Apply Customer Credit to an Invoice (FIFO):**
   - Open an `ISSUED` or `PARTIALLY_PAID` **Sales Invoice** (`/sales/invoices/[id]`) for a customer with available credit in that branch.
   - Click **Apply Customer Credit** on the credit banner and enter the amount to apply.
   - The system consumes the oldest credit sources first in **FIFO** order (`CRA-...`) and posts **Debit 2115 / Credit 1120** immediately without approval, as no cash leaves the bank.
3. **Request Customer Refund (Cash/Bank Payout):**
   - When returning unused `2115` credit back to the customer's bank account, open **Customer Detail** and click **Request Customer Refund**.
   - Choose the branch **Cash/Bank** account, enter the amount, date, transfer reference, and reason, then click **Submit Refund Request** (`RFD-...`).
   - While `PENDING_APPROVAL`, the requested credit is **reserved** to prevent double-spending and routed to the **Approval Inbox** (**Branch Manager** Tier 1 / **Owner or Co-Admin** Tier 2—individual review required, **not eligible for Bulk Approve**).
   - **Debit 2115 / Credit Cash/Bank** and bank balance deduction post only upon final approval. While still `PENDING_APPROVAL`, you can click **Cancel Refund** to release the credit reservation.

---

### Verifying Supplier Bill 3-Way Match & Paying AP

**3-Way Match** reconciles the **PO** (purchase order), **GRN** (goods physically received by the warehouse), and **Supplier Bill** (vendor invoice). **AP** (*Accounts Payable*) tracks amounts owed to suppliers.

1. Open **Finance → Accounts Payable** (`/finance/ap`).
2. Select the **Pending Verification** tab or click a bill number to view `/finance/ap/[id]`.
3. Check the **3-Way Match & 4-Path SoD Routing** card: compare **PO Subtotal**, **GRN Received**, **Billed Subtotal**, and **Billed Tax**, and verify that the supplier's beneficiary bank account is registered.
4. If everything matches and you did not create the bill, click **Verify 3-Way Match**.
   - The system posts the AP accrual journal (`2105` to `2101`) and sends the bill to the **Approval Inbox** (**Branch Manager** or **Tenant Admin**, based on approval limits).
   - If the branch has a single Accountant who had to create the bill manually, select **Escalate Verify (TA)** from the action menu.
5. Once approved (`APPROVED` or `PARTIALLY_PAID`), reopen `/finance/ap/[id]` and click **Pay AP**.
6. Select the branch **Cash/Bank** account, enter the payment amount and **Transfer Reference**, and click **Confirm Disbursement**. The system automatically posts the AP settlement journal (`2101` against the Cash/Bank account).
   - If the SoD path requires owner emergency approval (for example, exceeding limits or lacking an independent Accountant), click **Request TA Settlement**.

---

### Recording AP Payments (Multi-Bill & DP PO), Supplier Credit (`1125`), & Debit Notes

Beyond paying a single bill at `/finance/ap/[id]`, you can manage batch settlements, supplier advances, and purchase returns under **Purchasing**:

1. **Multi-Bill AP Payments & Supplier Deposits (DP PO) (`/purchasing/payments`):**
   - Open **Purchasing → AP Payments** (`/purchasing/payments`) and click **Record AP Payment / Supplier Deposit** (`/purchasing/payments/create`).
   - Select the branch, **Supplier**, **Cash/Bank** account, **Payment Date**, **Transfer Reference**, and optional payment proof attachment.
   - **Bill Settlement Mode:** allocate one transfer across one or multiple `APPROVED` / `PARTIALLY_PAID` bills (use **Auto-Allocate FIFO** to prioritize oldest due dates). If the transfer exceeds selected allocations, confirm overpayment to route the excess into **Supplier Credit Receivable (`1125`)**.
   - **Supplier Deposit (DP PO) Mode:** record a pre-bill vendor advance (optionally linked to an active PO). The system posts **Debit `1125` Supplier Credit Receivable / Credit Cash/Bank**, and supports PDF vouchers and CSV exports. Standard **4-Path AP SoD** still applies if you created any settled bill.
2. **Managing Supplier Credit (`1125`) & Apply Credit:**
   - Open **Purchasing → Suppliers → [Supplier]** (`/purchasing/suppliers/[id]`) to view the **Supplier Overpayment & Credit Ledger (`1125`)**, summarizing credit sources (*DP PO*, *AP Overpayment*, *Debit Note Surplus*) and application history.
   - To offset open `APPROVED` / `PARTIALLY_PAID` bills using `1125` credit, click **Apply Credit to Bill** on Supplier Detail or **Apply Credit** on Supplier Bill Detail (`/purchasing/bills/[id]`). The system consumes oldest credits first in **FIFO** order (`1125` → `2101`).
3. **Posting Purchase Debit Note Adjustments (`/purchasing/debit-notes`):**
   - After **Purchasing Staff** submits a **Debit Note** and it is approved (and **Warehouse Staff** completes **Dispatch Return** when physical goods are returned), open `/purchasing/debit-notes/[id]`.
   - Review the adjustment lines and click **Post Adjustment** to record the AP GL entry (reducing the linked bill payable or crediting **Supplier Credit Receivable `1125`**).

---

### Managing Chart of Accounts (COA) & Opening Balances

The **COA** (*Chart of Accounts*) lists all accounting codes for the company.

1. Open **Finance → Chart of Accounts** (`/finance/coa`).
2. To add a branch or tenant account:
   - Click **New COA Account** (`/finance/coa/accounts/create`), enter the account code, name, type, and branch, and save.
   - From the COA table, you can also edit details, activate/deactivate accounts, or delete accounts with no transactions.
3. To enter an **Opening Balance**:
   - Click **Submit Opening Balance** (`/finance/coa/opening-balances/create`).
   - Choose the **Posting Date** and input method (**Manual Lines** or **Bulk CSV**).
   - Enter debit and credit balances per account. Any imbalance automatically routes to `3999 Opening Balance Equity`.
   - Click **Submit Opening Balance**—the submission enters Tier 2 approval (**Tenant Admin**) before posting to the GL.

---

### Creating Manual Journals & Reversals

JapraERP's **GL** (*General Ledger*) is *append-only*—posted journals cannot be edited or deleted. Post corrections using a **Manual Journal** or **Reversal**.

1. Open **Finance → Journal Entries** (`/finance/journals`).
2. To create a manual adjustment journal:
   - Click **New Manual Journal** (`/finance/journals/create`).
   - Enter the **Posting Date**, description, and Debit/Credit lines until the balance shows **Balanced** (Rp 0 difference).
   - Click **Submit Manual Journal**. The journal enters your supervisor's **Approval Inbox** before posting to the GL; track its status in **My Submissions** or the pending submissions card on **Journals**.
3. To reverse an incorrect journal:
   - Open the journal detail at `/finance/journals/[id]` or choose the reverse action from the journal list.
   - Enter the reversal *reason* and posting date, then confirm. The system posts a new reversing journal while preserving the original audit record.

---

### Cash & Bank, Internal Transfers & Bank Statement Reconciliation

1. Open **Finance → Cash & Bank** (`/finance/cash-bank`).
2. To register a new cash or bank account, click **New Cash / Bank Account** (`/finance/cash-bank/accounts/create`) and link it to the matching COA account. You can also edit account details or toggle active/inactive status from the account list.
3. To transfer funds between two active Cash/Bank accounts in the same branch, click **Internal Transfer**, select the source and destination accounts, enter amount, date, and reference, and confirm to post a balanced transfer journal automatically.
4. To reconcile a bank statement:
   - Click **Start Bank Reconciliation** (`/finance/cash-bank/reconciliations/create`).
   - Select the bank account, **Statement Date**, and **Statement Ending Balance**, then upload or enter statement lines.
   - Open the draft reconciliation detail (`/finance/cash-bank/reconciliations/[id]`).
   - Check each row in **Statement Lines** that matches the ledger.
   - If the balance matches with zero variance, click **Match & Reconcile**.
   - If a *variance* remains, check **Create adjustment entry for ... variance**, add adjustment notes, and click **Match & Escalate Adjustment** to route the adjustment journal through the Approval Inbox. You can also print or download the reconciliation PDF.

---

### Closing Accounting Periods, Shortage Claims, & Tax Amendments

1. Open **Finance → Accounting Periods** (`/finance/periods`). This page has three tabs: **Accounting Periods**, **Tax Amendments**, and **Shortage Claims**.
2. **Locking an Accounting Period (Accounting Periods tab):**
   - Ensure the current monthly period exists (or create it from the period setup form).
   - Open the period detail (`/finance/periods/[id]`) to check the **0-Override Pre-Lock Guard Checklist**. Three mandatory checks cannot be bypassed: no open cashier shifts, no unsynced POS devices, and no unresolved POS anomalies.
   - When all three show **Clear**, click **Lock Period (0-Override)** from the list or detail page.
   - If a locked period must reopen temporarily for an audit correction, submit **Request 48-Hour Reopen** with a reason of at least 5 characters and click **Submit to TA PIN Approval** (a third or subsequent reopen requires **Escalate to Platform Compliance**).
3. **Resolving Shortage Claims (Shortage Claims tab):**
   - When a POS shift closes short and creates an employee claim, open the **Shortage Claims** tab.
   - On an open claim, choose a settlement method: **1. Cash Settlement** (click **Record Cash Settlement**), **2. Payroll Deduction** capped at 50% of gross pay under PP 36/2021 (click **Deduct (Auto Cap <= 50%)**), or **3. Write-Off** (requires Tenant Admin approval).
4. **Filing Tax Amendments (Tax Amendments tab):**
   - Click **New Tax Amendment** (or **Create Tax Amendment**) to draft a PPN/tax amendment (`/finance/periods/tax-amendments/create`).
   - After exporting the CSV for DJP e-Faktur / Coretax, open the amendment record, enter the official BPE receipt number in **Record BPE Filing Receipt**, and click **Mark Filed**.

---

### Verifying Payroll

1. Open **HR & Payroll → Payroll Runs** (`/hr/payroll`).
2. Review payroll batches prepared by HR & Payroll (`DRAFT` or `SUBMITTED`).
3. Verify recipients, allowances, PPh 21/BPJS deductions, and cashier shortage deductions in the **Regular Staff** sub-batch.
4. Click **Verify → Approval** to certify the calculation (or **Disburse & Post GL** on approved `REGULAR_STAFF` sub-batches when disbursement applies). The batch moves to `VERIFIED` and enters the **Approval Inbox** (Tenant Admin) for final approval before disbursement.

---

### Reconciling POS Quarantine & Offline Stock Opname *(if POS Add-on is active)*

1. Open **Point of Sale → Quarantined Batches** (`/pos?tab=quarantine`).
2. **Quarantined Transaction Batches** holds stalled offline POS transactions (such as from devices offline over 30 days or lost devices):
   - Review the receipt count and total amount on batches with status `PENDING_REVIEW`.
   - Choose a resolution: **Commit to Active Ledger**, **Commit with Adjustment**, or **Reject & Write Off**.
3. **Offline Sales vs. Stock Opname Conflicts** (at the bottom of the same page) shows offline POS transactions that overlap with a **Stock Opname** session:
   - Choose **Accept (Net Zero)** if the physical count already absorbed the difference, or **Post Shrinkage Journal** to post a stock shrinkage adjustment.
4. You can also monitor daily cashier reports in **Point of Sale → Closing & Z-Reports** (`/pos?tab=orders`) and failed sync queues in **Sync Resolution Center** (`/pos?tab=sync`).

---

### Verifying Asset Depreciation & Disposal Net Book Value *(if Asset & Maintenance Add-on is active)*

1. Open **Asset & Maintenance** (`/assets`) and select the **Depreciation Schedule** tab.
2. Select **Period (YYYY-MM)** and review the **Straight-Line Preview** table.
3. If Warehouse/BM already created a *Draft Run*, click **Verify & Post** in **Depreciation Runs & Journal History**; otherwise click **Verify & Post Journal (6301/1502)** to run and post monthly depreciation to the GL (the system prevents duplicate runs for the same period).
4. When an asset disposal or sale request (`DRAFT` and not created by you) appears on the **Asset Disposal** tab, click **Verify NBV** to confirm its Net Book Value before Branch Manager or Tenant Admin approval.

---

### Monitoring Marketplace Settlements *(if Sales Channels Add-on is active)*

1. Open **Sales Channels** (`/sales-channels`).
2. Under **Marketplace Orders & Settlement Queue**, monitor **External Order**, **Provider** (Shopee, Tokopedia, TikTok Shop), **Gross**, **Net Settlement**, and order status (such as `PAYOUT_SETTLED` / `Payout Settled`).

---

### Viewing Financial Reports, Inventory Valuation & Multi-Currency

1. Open **Finance → Financial Reports** (`/finance/reports`).
2. Select the statement tab you need: **Trial Balance**, **Profit & Loss**, **Balance Sheet**, or **Cash Flow**. Owners/Co-Admins can also toggle between **Branch Scope** and **Consolidated** views.
3. Set the date filter (**Date From** / **Date To**, or **As of Date** for the Balance Sheet), use the account search or quick range presets, and click **Export CSV** or **Export PDF** to download or print official statements.
4. To verify inventory subledger alignment against GL account **`1130`** (*Inventory*) and inspect dead stock, open **Inventory → Valuation & Aging** (`/inventory/reports`), which also provides **Export CSV** and **Export PDF**.
5. If your branch transacts in foreign currencies, open **Finance → Multi-Currency & Consolidation** (`/finance/currencies`) to review **Currencies & Exchange Rates** (including **Sync BI JISDOR** to pull Bank Indonesia reference rates, plus editing or deleting rates) and **FX Gain/Loss & Revaluation**. PDF and CSV exports are also available across **Journals**, **Cash & Bank**, **Tax Amendments**, and **Multi-Currency**.

---

## 5. Handoffs with Other Roles

- **Upstream (before you):**
  - **Sales Staff** creates **Quotations** and confirmed **Sales Orders** → you issue **Sales Invoices** and verify **AR**.
  - **Purchasing Staff** creates **PRs/RFQs/POs**, **Debit Notes**, and draft **Supplier Bills**, while **Warehouse Staff** records **GRNs** & **Dispatch Return** → you run **3-Way Match**, **Pay AP / AP Payments**, **Apply Credit (`1125`)**, and **Post Adjustment** on **Debit Notes**.
  - **Warehouse Staff** runs **Stock Opname** and manages **Assets** → you verify asset depreciation/NBV and reconcile offline opname conflicts.
  - **HR & Payroll** prepares **Payroll Runs** → you verify payroll calculations before final approval.
  - **POS Cashiers** & **Branch Manager** close POS shifts → you review **Z-Reports**, **Quarantined Batches**, and resolve **Shortage Claims**.
- **Downstream (after you):**
  - **Branch Manager** or **Tenant Admin** approves items you submit or verify (**Manual Journals**, **Opening Balances**, verified **AP Bills**, escalated **AR Verification** (`AR_VERIFICATION`), **Customer Refunds** (`CUSTOMER_REFUND`), **Reversals**, **Period Reopens**, verified **Payroll Batches**) in **Approval Inbox** (`/approvals`).

---

## 6. Why Can't I…?

- **Q: Why can't I click "Verify AR Settlement" on a Sales Invoice I just created?**
  - **A:** The **SoD Maker Guard** bars an invoice creator from verifying payment on their own invoice. Click **Escalate to Tenant Admin** for supervisor verification, or ask another Branch Accountant at the same branch to verify it.
- **Q: Why is there no "Approve" button in Approvals, and why does my menu say "My Submissions"?**
  - **A:** Branch Accountant is not an approver role by default. **Branch Manager** (within branch limits) or **Tenant Admin / Co-Admin** (above limits / executive level) approve transactions.
- **Q: Why can't I disburse payroll ("Disburse Payroll & Post GL") after verifying a Payroll Run?**
  - **A:** Payroll disbursement is exclusive to **Tenant Admin / Co-Admin** after final approval (and external auditor sign-off where required).
- **Q: Why can't I create a Purchase Order (PO) or record a GRN?**
  - **A:** **Purchasing Staff** creates POs and **Warehouse Staff** records physical **GRNs**. Separating purchasing, receiving, and payment prevents one person from manipulating the entire cycle.
- **Q: Why does a "Customer Refund" go to the Approval Inbox while "Apply Customer Credit" posts immediately?**
  - **A:** **Apply Customer Credit** is an internal ledger offset between customer credit liability (`2115`) and accounts receivable (`1120`)—no cash leaves the company. A **Customer Refund** disburses actual cash from **Cash/Bank**, so it requires tiered approval (**Branch Manager** / **Owner**) and cannot be **Bulk Approved**.
- **Q: Why does the system ask for explicit confirmation when a customer transfer exceeds the open invoice balance?**
  - **A:** To guard against typos. If the overpayment is genuine (for example, when a Credit Note lowered the invoice after the customer transferred the full amount), enable **Allow Overpayment** so the excess cleanly enters **2115 Customer Credit Liability** for future invoice application or refund.
- **Q: When should I use "Pay AP" at `/finance/ap/[id]` vs. "AP Payments" at `/purchasing/payments`?**
  - **A:** Use **Pay AP** at `/finance/ap/[id]` for quick single-bill disbursements or when triggering **Request TA Settlement** escalation. Use **Purchasing → AP Payments** (`/purchasing/payments`) when settling multiple bills in one bank transfer (*multi-bill*), recording a **Supplier Deposit / DP PO (`1125`)**, or handling supplier overpayments.
- **Q: Why can't I close or lock an Accounting Period?**
  - **A:** All **3 Pre-Lock Guards** at `/finance/periods/[id]` must show **Clear** (no open cashier shifts, no unsynced POS terminals, and no pending POS anomalies). You or the **Branch Manager** must clear those items first.

---

## 7. Tips & Common Mistakes

- **Never create and verify the same document:** If your branch has only one Accountant and you must draft a transaction (such as a Manual AP Bill), the system requires escalation to the **Branch Manager** or **Tenant Admin** because no independent checker exists.
- **Check the supplier bank account before 3-way match:** Confirm Purchasing entered the **Beneficiary Bank Account** on the Supplier record before you initiate AP payment.
- **Watch workspace subscription status:** Notify the Owner immediately if the workspace enters **Grace Period**. In **Suspended (Read-Only)** or **Hard Suspended**, you can only view or export data—journals, invoices, and payments are disabled.
- **Never delete journals:** Always correct posting errors with a **Reversal** journal to keep the audit trail intact.

---

← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
