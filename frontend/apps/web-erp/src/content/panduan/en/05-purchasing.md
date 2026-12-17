# Purchasing Staff

## 1. Who You Are

You manage supplier records (**Suppliers**), prepare purchase requests (**Requisitions / PR**) and vendor quote comparisons (**RFQs & Quotes**), create purchase orders (**PO**), submit purchase return/adjustment claims (**Debit Notes**), and prepare draft **Supplier Bills** for the finance team to match. Under **SoD** (*Segregation of Duties*—separating who orders, receives, and pays), you focus on planning, procurement, and bill/return preparation.

> [!NOTE]
> The business owner (**Tenant Admin** / **Co-Admin**) can customize role permissions in **Workspace → Roles & Permissions**. This guide describes the **default** permissions for Purchasing Staff.

---

## 2. How to Sign In

1. Open the workspace login page (`app.japra.com/login`).
2. Select the **Email Sign-In** tab (Purchasing Staff sign in with a work email, not a Staff ID).
3. Enter your **Work email** and **Password**, then click **Sign In to Workspace** (or use SSO if enabled by your company).
4. If 2FA/MFA is active on your account, enter the 6-digit verification code.
5. You land directly on your branch **Dashboard** (`/dashboard`).

---

## 3. Menus You See

| Menu | Sub-menu | Purpose |
| --- | --- | --- |
| **My Submissions** | **Active**, **History** | Track PRs, POs, and Debit Notes you submitted for supervisor approval (`/approvals?tab=my_submissions`). |
| **Dashboard** | — | Overview of branch purchasing operations (`/dashboard`). |
| **Purchasing** | **Requisitions** | Create Purchase Requisitions (PR), submit for approval, and convert approved PRs to an RFQ or draft PO (`/purchasing/requisitions`). |
| **Purchasing** | **RFQs & Quotes** | Create RFQs, record and compare vendor quotes, and award the winning supplier (**Award & Create PO**) (`/purchasing/rfqs`). |
| **Purchasing** | **Purchase Orders** | Create new POs, edit or cancel drafts, submit for approval, print PDFs, and send POs to suppliers (`/purchasing/orders`). |
| **Purchasing** | **Supplier Bills** | Draft supplier bills (with vendor invoice and Faktur Pajak numbers) and send them to Finance's 3-way match queue (`/purchasing/bills`). |
| **Purchasing** | **AP Payments** | View vendor disbursements and **Supplier Deposits (DP PO)** recorded by Finance *(view-only)* (`/purchasing/payments`). |
| **Purchasing** | **Debit Notes** | Draft vendor Debit Notes / purchase returns against Supplier Bills or GRNs and submit them to the Approval Inbox (`/purchasing/debit-notes`). |
| **Purchasing** | **Suppliers** | View, create, edit, soft-delete, or restore supplier records, and view **Supplier Credit (`1125`)** balances (`/purchasing/suppliers`). |
| **Inventory** *(if Inventory is active)* | **Products** | View products, SKUs, and remaining branch stock before ordering *(view-only)* (`/inventory/products`). |
| **Inventory** *(if Inventory is active)* | **Replenishment** | Monitor SKUs below reorder levels (*Critical* / *Low*) and generate **Draft PRs** directly from selected items (`/inventory/replenishment`). |
| **Inventory** *(if Inventory is active)* | **Valuation & Aging** | View branch inventory valuation and stock aging reports *(view-only)* (`/inventory/reports`). |
| **Inventory** | **Batch, Expiry & Bins** | View batch and expiry details *(view-only)* (`/inventory/warehouse`). |
| **Manufacturing** *(Add-on, non-Basic)* | — | View Bills of Materials (BOM) and Work Orders for raw-material planning *(read-only)* (`/manufacturing`). |

> [!NOTE]
> **Purchasing → Goods Received** (GRN), **Inventory → Stock Movements**, **Stock Opname**, and **Branch Transfer** are hidden from Purchasing Staff to preserve Segregation of Duties (SoD). On **AP Payments** and **`1125`** supplier credit ledgers, you have read-only visibility; recording payments and applying credits belong to the **Branch Accountant** / **Approver**.

---

## 4. Core Workflows

### Managing Suppliers

1. Open **Purchasing → Suppliers** (`/purchasing/suppliers`).
2. Click **+ Supplier** (`/purchasing/suppliers/create`) to register a new supplier.
3. Enter supplier details, PIC contact, payment terms (such as `NET 30d`), **NPWP**, and **beneficiary bank account** (required so the Branch Accountant can pay bills later).
4. Save the supplier record.
5. From the **Suppliers** table, you can edit records, move them to the **Deleted** tab, or **Restore** them when needed. On a supplier's detail page (`/purchasing/suppliers/[id]`), you can also monitor the **Supplier Overpayment & Credit Ledger (`1125`)** funded by PO deposits, overpayments, or Debit Notes.

---

### Creating Purchase Requisitions (PR) & Comparing RFQs

When a purchase requires upfront request approval or competitive vendor quotes:

1. **From Replenishment or Purchase Requisition (PR):**
   - Open **Inventory → Replenishment** (`/inventory/replenishment`) to see SKUs with projected stock below reorder thresholds (factoring on-hand stock plus incoming POs and transfers), select items, and click **Draft PR** to create a draft PR automatically; or
   - Open **Purchasing → Requisitions** (`/purchasing/requisitions`) and click **+ Requisition** (`/purchasing/requisitions/create`).
   - Select the branch, enter requested items and estimated costs, then click **Save as Draft** or **Save & Submit for Approval**.
   - Once `APPROVED`, open the PR detail page (`/purchasing/requisitions/[id]`) to create an RFQ or click **Convert to PO** to generate a draft PO.
2. **RFQs & Quotes:**
   - Open **Purchasing → RFQs & Quotes** (`/purchasing/rfqs`) and click **+ RFQ** (`/purchasing/rfqs/create`), or launch it from an approved PR.
   - Select invited suppliers and requested items, then click **Open RFQ** so vendor quotes can be recorded (you can also print the RFQ PDF).
   - Enter each vendor's pricing via **Record Quote**, compare totals and terms side by side, and click **Award & Create PO** on the selected supplier to generate a draft PO automatically.

---

### Creating Purchase Orders (PO) & Submitting for Approval

A **PO** (*Purchase Order*) is an official order to a supplier that requires approval before goods can ship or enter the warehouse.

1. Open **Purchasing → Purchase Orders** (`/purchasing/orders`) and click **+ Purchase Order** (`/purchasing/orders/create`).
2. In order details, confirm the destination **Branch**, select the **Supplier**, and set **Expected Delivery**.
3. Under **Order Items**, add 1–100 SKUs with **UoM** (*Unit of Measure*), quantity, unit price, and **PPN** rate.
4. Add **Notes & Delivery Instructions** for the supplier or warehouse team (such as Faktur Pajak requirements or warehouse receiving hours).
5. In the **Purchase Order Summary** panel, choose one action:
   - **Save as Draft**: saves the PO as `DRAFT` (you can still edit via **Edit Draft** or cancel via **Cancel Draft**).
   - **Save & Submit for Approval**: saves and sends the PO straight to the **Approval Inbox** (`PENDING_APPROVAL`).
6. If you saved as `DRAFT`, you can submit it later from the PO list or PO detail (`/purchasing/orders/[id]`) by clicking **Submit for Approval**.
7. Track approval progress in **My Submissions → Active** (`/approvals?tab=my_submissions`):
   - POs within the branch limit go to the **Branch Manager**.
   - POs above the branch limit escalate automatically to the **Tenant Admin / Co-Admin**.
   - If returned with **Request Changes**, update the PO and **Resubmit**.
8. Once the PO reaches `APPROVED`, open the row action menu in `/purchasing/orders` to:
   - **Print / PDF**: download or print the official PO PDF;
   - **Send Email** or **Send WhatsApp**: send the approved PO directly to the supplier.

---

### Creating Draft Supplier Bills

When a supplier sends an invoice (usually with or after delivery), record a draft bill for the Accountant.

1. Open **Purchasing → Supplier Bills** (`/purchasing/bills`) and click **+ Supplier Bill** (`/purchasing/bills/create`).
2. Select the **Supplier** and attach the matching **Linked PO** (or create a non-PO bill for direct purchases without a PO).
3. Enter **Vendor Invoice** (supplier's invoice number), **Faktur Pajak** (if applicable), and **Due Date**.
4. Review and adjust line items, quantities, unit prices, and PPN rates.
5. In **Bill Summary**, choose:
   - **Save as Draft**: saves as `DRAFT` if details are still incomplete.
   - **Save & Submit for 3-Way Match**: sends the bill directly to the **Branch Accountant**'s **Accounts Payable** queue (`PENDING_VERIFICATION`).
6. Bills saved as `DRAFT` can be edited, canceled, or submitted via **Submit for 3-Way Match** from the **Supplier Bills** list.

---

### Submitting Purchase Debit Notes (Returns & Bill Adjustments)

Use **Debit Notes** when returning goods to a supplier or claiming an invoice/price reduction after receipt or billing.

1. Open **Purchasing → Debit Notes** (`/purchasing/debit-notes`) and click **+ Debit Note** (`/purchasing/debit-notes/create`).
2. Choose the **Supplier**, link the source **Supplier Bill** or **GRN** (when applicable), select the return/adjustment reason, and enter the affected line items.
3. Save as `DRAFT` or click **Submit for Approval** to send it to the **Approval Inbox** (**Branch Manager** / **Tenant Admin**).
4. Once `APPROVED`, the handoff continues under SoD:
   - If physical goods leave the warehouse, **Warehouse Staff** (or **Branch Manager**) clicks **Dispatch Return** on `/purchasing/debit-notes/[id]`.
   - Next (or directly for price-only adjustments), **Branch Accountant** clicks **Post Adjustment** to post the AP reduction or credit **Supplier Credit Receivable (`1125`)**.

---

## 5. Handoffs with Other Roles

- **Upstream (before you):**
  - **Warehouse Staff** or **Branch Manager** monitors low stock in **Inventory → Products** or **Inventory → Replenishment** and requests replenishment (or generates a Draft PR).
- **Downstream (after you):**
  - **Branch Manager** or **Tenant Admin** approves your **PRs**, **POs**, and **Debit Notes** in **Approvals** (`/approvals`).
  - **Warehouse Staff** (or **Branch Manager**) receives physical goods against the `APPROVED` PO by recording a **GRN** in **Purchasing → Goods Received** (`/purchasing/grn`), and dispatches physical returns (**Dispatch Return**) on approved **Debit Notes**.
  - **Branch Accountant** reconciles the PO, GRN, and your draft **Supplier Bill** (**3-Way Match**), posts **Debit Note** GL adjustments (**Post Adjustment**), records **AP Payments** (multi-bill or DP PO) at `/purchasing/payments`, and applies **Supplier Credit (`1125`)** at `/purchasing/suppliers/[id]` or `/purchasing/bills/[id]`.

---

## 6. Why Can't I…?

- **Q: Why is "Goods Received" (GRN) missing from my sidebar, and why can't I receive goods?**
  - **A:** Under **SoD** (*Segregation of Duties*), the person who creates a PO cannot record its physical receipt (*anti-self-GRN*) to prevent inflated stock counts or fictitious orders. **Warehouse Staff** or the **Branch Manager** (if not the PO creator) records the **GRN**.
- **Q: Why can't I verify 3-way match, pay a Supplier Bill, record an AP Payment, or click "Post Adjustment" on a Debit Note?**
  - **A:** Bill verification (**3-way match**), disbursements (**Pay AP** / **AP Payments**), applying **`1125`** supplier credits, and posting **Debit Note** GL adjustments belong to the **Branch Accountant** (or **Tenant Admin / Branch Manager** depending on the SoD path). Your step finishes when you click **Submit for 3-Way Match** or submit a **Debit Note** for approval.
- **Q: Why can't I click "Dispatch Return" on an approved Debit Note?**
  - **A:** Like GRNs, physical return shipments out of the warehouse can only be recorded by **Warehouse Staff** or **Branch Manager** to keep stock counts accurate and enforce Segregation of Duties (SoD).
- **Q: Why can't I approve a PO I created?**
  - **A:** The system prohibits *self-approval*. Either the **Branch Manager** (within branch limits) or **Tenant Admin / Co-Admin** must approve it.
- **Q: Why are "Send Email" and "Send WhatsApp" missing on my PO?**
  - **A:** Both actions appear only after the PO reaches **APPROVED** (or partially/fully received). A `DRAFT` or `PENDING_APPROVAL` PO cannot be sent to suppliers as an official order.
- **Q: Why can't I record Stock Opname or Stock Movements?**
  - **A:** In **Inventory**, Purchasing Staff have view-only access to **Products** and **Batch, Expiry & Bins** for buying reference. **Warehouse Staff** handle all physical stock movements.

---

## 7. Tips & Common Mistakes

- **Fill in supplier bank details early:** Adding the *beneficiary bank account* in **Suppliers** lets the **Branch Accountant** pay AP bills without follow-up requests.
- **Wait for approval before sending a PO:** Always wait until status changes to `APPROVED` before clicking **Send Email** or **Send WhatsApp**, because **Warehouse Staff** can only create **GRNs** against `APPROVED` POs.
- **Double-check Vendor Invoice and Faktur Pajak numbers:** Typos in invoice numbers or quantities on a **Supplier Bill** cause the **3-Way Match** check to fail during Accountant review.
- **Check workspace subscription status:** When a workspace is **Suspended (Read-Only)** or **Hard Suspended**, PO and draft bill creation stays disabled until the Owner settles the SaaS invoice.

---

← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
