# Warehouse Staff

## 1. Who You Are

You handle all physical inventory movements and operational asset tracking at the branch warehouse: receiving supplier deliveries (**GRN**), managing product catalogs and unit conversions (**Multi-UoM**), dispatching sales orders (**Delivery Order**), running physical counts (**Stock Opname**), processing branch transfers, managing batches, bins, and expiry dates, and tracking physical asset maintenance.

> [!NOTE]
> The business owner (**Tenant Admin** / **Co-Admin**) can customize role permissions in **Workspace → Roles & Permissions**. This guide describes the **default** permissions for Warehouse Staff.

---

## 2. How to Sign In

Warehouse Staff do not need a personal email—you sign in with a **Staff ID** issued by the Branch Manager or Owner.

1. Open the workspace login page (`app.japra.com/login`).
2. Select the **Staff ID** tab at the top of the login form.
3. Fill in these fields:
   - **Workspace Code / Tenant Slug**: your company workspace code (for example, `kopi-nusantara`).
   - **Username / Staff ID**: your warehouse staff code (for example, `WHS-01`).
   - **Credential**: choose your assigned sign-in method—**Password** (at least 8 alphanumeric characters) or **6-Digit POS PIN** (6 digits).
4. Click **Sign In to Workspace**.
5. If you forget your credentials or are signing in for the first time, click **Temp PIN via Admin** on the login screen and ask your **Branch Manager** (via **HR & Payroll → Staff**) or **Tenant Admin** (via **Workspace → Members**) to issue a one-time temporary credential.
6. You land on your branch **Dashboard** (`/dashboard`).

---

## 3. Menus You See

Most warehouse menus appear only when your branch enables the **Inventory** module.

| Menu | Sub-menu | Purpose |
| --- | --- | --- |
| **My Submissions** | **Active**, **History** | Track submissions awaiting approval (**Stock Opname** results, **Stock Adjustments**, paid service tickets, or asset disposal requests) (`/approvals?tab=my_submissions`). |
| **Dashboard** | — | Overview of warehouse operations and branch dispatch queues (`/dashboard`). |
| **Purchasing** | **Goods Received** | Record physical goods received (**GRN**) against approved POs *(shown when Inventory is active)* (`/purchasing/grn`). |
| **Purchasing** | **Debit Notes** | Dispatch physical purchase returns (**Dispatch Return**) for approved **Debit Notes** (`/purchasing/debit-notes`). |
| **Inventory** *(if Inventory is active)* | **Products** | Manage product catalogs (view detail, edit, archive/restore), categories, CSV export, and **Multi-UoM** (*Unit of Measure*) conversions (`/inventory/products`). |
| **Inventory** | **Stock Movements** | View **Stock Ledger Movements**, create and print **Delivery Orders (DO)**, update courier/tracking numbers, export CSV, and receive physical sales returns (`/inventory/movements`). |
| **Inventory** | **Stock Opname** | Open physical count sessions, enter actual SKU quantities, print/download PDF, export CSV, and submit adjustments for approval (`/inventory/opnames`). |
| **Inventory** | **Stock Adjustments** | Create reason-coded stock adjustments/write-offs (*Damaged*, *Expired*, *Shrinkage*, *Internal Use*, *Sample*, *Found*), print/download PDF, export CSV, and submit to Approval Inbox (`/inventory/adjustments`). |
| **Inventory** | **Replenishment** | Monitor SKUs below reorder levels (including incoming POs/transfers), export CSV, and generate **Draft PR** or **Draft Transfer** in one click (`/inventory/replenishment`). |
| **Inventory** | **Valuation & Aging** | View *Moving Average* inventory valuation vs GL **`1130`** and stock aging/dead-stock reports with CSV/PDF export (`/inventory/reports`). |
| **Inventory** | **Branch Transfer** | Create, **Dispatch**, print/download PDF, and **Receive** stock transfers between branches *(hidden on Trial plans or when transfers are disabled)* (`/inventory/transfers`). |
| **Inventory** | **Batch, Expiry & Bins** | Manage batch/lot numbers, bin/rack locations (`/inventory/warehouse/create`), expiry alerts, CSV exports, and **FEFO/FIFO** allocation (`/inventory/warehouse`). |
| **Manufacturing** *(Add-on, non-Basic)* | — | View production recipes (BOM) and Work Orders (read-only) (`/manufacturing`). |
| **Asset & Maintenance** *(Add-on, non-Basic)* | — | Register physical assets, scan or print QR tags, schedule and log service tickets, and request asset disposals (`/assets`). |

---

## 4. Core Workflows

### Recording Goods Received Notes (GRN)

A **GRN** (*Goods Received Note*) records physical receipt of supplier goods, increases warehouse stock automatically, and posts inventory accounting entries.

1. Open **Purchasing → Goods Received** (`/purchasing/grn`).
2. Click **+ Record GRN** (`/purchasing/grn/create`).
3. Select an `APPROVED` (or `PARTIALLY_RECEIVED`) **Purchase Order**, then enter the supplier's delivery note number in **Delivery Note**.
4. Inspect incoming items on each line and enter:
   - **Accepted Good Qty**: usable/salable quantity (added to stock);
   - **Damaged / RTV Qty**: damaged or rejected quantity.
   - Built-in *Over-Received protection* prevents receiving more than the remaining PO quantity.
5. Check **Receiving Summary**, then click **Post GRN & Update Stock**.
   - **SoD rule (Anti-Self-GRN):** A PO creator cannot record a GRN for their own PO.
6. To undo a mistaken receipt, open the GRN list and click **Reverse** to roll back stock and accounting entries cleanly.

---

### Dispatching Purchase Returns — Debit Note (`Dispatch Return`)

When **Purchasing Staff** creates a vendor return **Debit Note** and it is approved in the **Approval Inbox**:

1. Open **Purchasing → Debit Notes** (`/purchasing/debit-notes`) and open the approved Debit Note awaiting return shipment.
2. Verify the SKU items and return quantities, then click **Dispatch Return** at `/purchasing/debit-notes/[id]`.
3. The system deducts the physical inventory from the branch warehouse and hands off the Debit Note to the **Branch Accountant** to post the AP / **`1125`** adjustment (**Post Adjustment**).

---

### Managing Products & Multi-UoM Conversions

**Multi-UoM** (*Multi-Unit of Measure*) lets you buy a product in bulk units (such as Carton or Box) and store or sell it in base units (such as Pcs).

1. Open **Inventory → Products** (`/inventory/products`).
2. Click **Manage Categories** to add or edit categories, **Export CSV** to download stock listings, or **Create Product** (`/inventory/products/create`) to add a new SKU.
3. Fill in product details, SKU, **Base UoM** (smallest base unit, such as `Pcs`), and price.
4. Under **Multi-UoM Conversions**, click **Add UoM** to define alternate units (for example, **UoM Name** = `Box`, **Qty in Pcs** = `12`).
5. Save the product. Click any product row to view its detail page (`/inventory/products/[id]`) with branch stock and movement history, or use the table action menu to edit, soft-archive (**Archive Product**), or **Restore** archived SKUs.

---

### Monitoring Stock Movements, Dispatching Delivery Orders (DO), & Receiving Returns

1. Open **Inventory → Stock Movements** (`/inventory/movements`). This page has two main tabs:
   - **Stock Ledger Movements**: incoming and outgoing branch stock ledger (filterable by branch, product, and movement type).
   - **Outbound Delivery Orders & Returns**: customer dispatches and physical sales returns.
2. **Dispatching a Delivery Order (DO):**
   - A **DO** (*Delivery Order*) is the physical dispatch document for a confirmed **Sales Order (SO)**.
   - Switch to **Outbound Delivery Orders & Returns** and click **Dispatch Delivery Order** (`/inventory/movements/delivery-orders/create`).
   - Select a ready **Sales Order**, choose the **OOS Handling** mode for shortages, and enter **Courier** and **Tracking No.** (optional; can be added later).
   - Enter the quantity dispatched per SKU line (partial or full).
   - Click **Dispatch Delivery Order**. Branch stock and COGS (*Moving Average*) update automatically on posting. You can immediately click **Print Delivery Order** (A4 or Dot Matrix format), click **Download PDF**, open the DO detail view (`/inventory/movements/delivery-orders/[id]`), or add/update logistics later via **Add Tracking / Update Tracking** (**Export CSV** is also available for DOs and stock movements).
   - **SoD rule (Anti-Self-Dispatch):** A Sales Order creator cannot post a Delivery Order for their own SO.
3. **Receiving Physical Sales Returns:**
   - Approved return **Credit Notes** appear in the **Pending Return Receipts** card on the **Outbound Delivery Orders & Returns** tab.
   - Once the returned items arrive and pass inspection, click the confirm receipt action on that row to restore stock and inventory ledger balances.

---

### Running Stock Opname (Physical Stock Count)

**Stock Opname** reconciles physical shelf quantities against system stock balances.

1. Open **Inventory → Stock Opname** (`/inventory/opnames`).
2. Click **Start Opname** to open a new session; pick a scope preset or add **Session Notes** (such as aisle or rack names), then click **Start Session**.
3. On an `IN_PROGRESS` session, click **Count SKUs** (or open `/inventory/opnames/[id]`) to open the count workspace.
4. Select each SKU, enter the actual **Counted Qty**, and add line notes for any discrepancy. The system records a snapshot of system stock at count time.
5. Once all SKUs are counted, click **Submit for approval** (from the detail page or table action menu). While `IN_PROGRESS`, you can also print/download PDF (**Print / PDF**, **Download PDF**), export CSV, or cancel via **Cancel opname**.
6. The session awaits **Branch Manager** or **Tenant Admin** review in the **Approval Inbox** before any adjustment journal posts.

---

### Submitting Stock Adjustments (Reason-Coded Write-Offs & Surpluses)

Use **Stock Adjustments** to record non-opname inventory adjustments (damaged goods, spoilage, shrinkage, internal use, marketing samples, or surplus findings).

1. Open **Inventory → Stock Adjustments** (`/inventory/adjustments`) and click **+ Adjustment** (`/inventory/adjustments/create`).
2. Choose a **Reason Code**:
   - Outbound write-offs (*Write-Off −*): **Damaged / Broken**, **Expired / Spoilage**, **Shrinkage / Loss**, **Internal Use**, or **Marketing / Sample**.
   - Inbound additions (*Inbound +*): **Found / Surplus**.
3. Set the adjustment date and add SKU lines with adjustment quantities (the form blocks negative adjustments exceeding on-hand stock).
4. Click **Save Draft Adjustment** (`DRAFT`, editable/cancellable at `/inventory/adjustments/[id]`), or toggle **Submit directly for approval** and click **Save & Submit Adjustment** to send straight to the **Approval Inbox**.
5. Print or download PDFs (**Print / PDF**, **Download PDF**) and **Export CSV** anytime. Once approved by a **Branch Manager** or **Tenant Admin**, branch stock and GL postings (`5103` / `6102` against `1130 Inventory`) update automatically.

---

### Monitoring Replenishment, Valuation & Aging

1. **Replenishment Workbench (`/inventory/replenishment`):**
   - Track SKUs with projected stock below *Min Reorder Level* (factoring on-hand stock plus incoming POs and transfers) across **Needs Reorder**, **Critical**, **Low**, **Incoming Covered**, and **All Monitored**.
   - Select items (adjusting order quantities if needed) and click **Draft Transfer** to source from a surplus branch (when transfers are enabled), click **Draft PR** to generate a Purchase Requisition (when permitted), or click **Export CSV**.
2. **Valuation & Stock Aging (`/inventory/reports`):**
   - The **Valuation & GL Reconciliation** tab reports as-of-date *Moving Average* valuation reconciled against GL COA **`1130`** (with **Export CSV** and **Export PDF**).
   - The **Stock Aging / Dead Stock** tab groups stock age buckets (including never-sold or >90-day items) with **Export CSV**.

---

### Managing Branch Transfers

> [!NOTE]
> **Inventory → Branch Transfer** is available only on paid plans (**Basic** and above) when branch transfers are enabled for the workspace. It stays hidden during **Trial**.

1. Open **Inventory → Branch Transfer** (`/inventory/transfers`).
2. **Creating & Dispatching a Transfer (Origin Branch):**
   - Click **Create Transfer** (`/inventory/transfers/create`), choose the destination branch, add SKUs and quantities, and save (`DRAFT`).
   - When the goods leave the origin warehouse, click **Dispatch Transfer** (status changes to `IN_TRANSIT`). You can also open `/inventory/transfers/[id]`, print/download PDFs, and **Export CSV**.
3. **Receiving a Transfer (Destination Branch):**
   - Open **Branch Transfer** at the destination branch, locate the `IN_TRANSIT` transfer, and click **Receive**.
   - Enter **Received Qty** per line. If the received quantity differs (short or over), select the appropriate *shortage/over-receive resolution* and confirm.
   - **SoD rule:** The staff member who clicks **Dispatch** cannot click **Receive** on the same transfer.

---

### Managing Batches, Expiry, & Bins

1. Open **Inventory → Batch, Expiry & Bins** (`/inventory/warehouse`). To register new lots or bins via the dedicated creation form, click the create action to open `/inventory/warehouse/create` (**Receive Lot / Batch** & **Create Bin / Rack Location**). Three tabs are available (all supporting **Export CSV**):
   - **Batches & Lots**: register new batches/lots with expiry dates, move batches between bins using the **Branch / Bin** dropdown, or switch batch status between **Quarantine** and **Active**.
   - **Bins & Racks**: create bin codes (zone, aisle, rack, level, capacity) and activate or deactivate bins.
   - **Expiry & FEFO/FIFO**: monitor items nearing expiration (`Expiring ≤ 30d` or `Expired`) and configure outbound allocation by **FEFO** (*First Expired, First Out*) or **FIFO** (*First In, First Out*).

---

### Managing Assets & Maintenance *(if Asset & Maintenance Add-on is active)*

1. Open **Asset & Maintenance** (`/assets`).
2. **Registering & Tracking Assets (Asset Register tab):**
   - Click **Register Asset** to record physical assets (machinery, warehouse equipment, vehicles) with location and acquisition cost, then activate the asset.
   - Use **Scan Asset Tag / Code** + **Scan Tag** for quick lookup, or click **Tag** on an asset row to print its QR label.
3. **Maintenance Schedules & Service Tickets (Maintenance & Service tab):**
   - Create preventive maintenance schedules or click **New Service Ticket** to report equipment issues.
   - If a ticket has an estimated cost (`Est. Cost > 0`), click **Submit Approval** so the **Branch Manager** or **Tenant Admin** approves it before service expenses post. Mark the ticket **Complete** once finished.
4. **Requesting Asset Disposal (Asset Disposal tab):**
   - Open an asset's detail view and submit **Request Disposal**. The request starts as `DRAFT` for the **Branch Accountant** to verify Net Book Value before supervisor approval.

---

## 5. Handoffs with Other Roles

- **Upstream (before you):**
  - **Purchasing Staff** creates and gets approval for **POs** (`APPROVED`) → you record the **GRN** when goods arrive; and submits **Debit Notes** (`APPROVED`) → you record **Dispatch Return**.
  - **Sales Staff** creates confirmed **Sales Orders (SO)** → you create and dispatch **Delivery Orders (DO)** and receive physical returns from **Credit Notes**.
- **Downstream (after you):**
  - **Branch Accountant** uses your **GRN** for **3-Way Match** against the PO and **Supplier Bill**, posts **Debit Note** GL adjustments (**Post Adjustment**), reconciles opname conflicts with offline POS sales, and verifies depreciation and Net Book Value (NBV) on asset disposals you manage.
  - **Branch Manager** / **Tenant Admin** approve **Stock Opname** adjustments, **Stock Adjustments**, paid service tickets, and asset disposals in **Approvals** (`/approvals`), while **Purchasing Staff** process **Draft PRs** generated from **Replenishment**.

---

## 6. Why Can't I…?

- **Q: Why can't I see prices, create Purchase Orders (PO), or view Supplier Bills?**
  - **A:** Creating POs and managing vendor invoices belong to **Purchasing Staff**. To prevent fraud (SoD), warehouse staff who control physical stock cannot create POs or choose suppliers.
- **Q: Why can't I record a GRN for a specific PO?**
  - **A:** Two reasons apply: (1) the PO is not yet `APPROVED` (still `DRAFT` or `PENDING_APPROVAL`), or (2) you (or your account) created that PO—the *anti-self-GRN* rule blocks it.
- **Q: Why can't I approve my own Stock Opname or Stock Adjustment submissions?**
  - **A:** Inventory adjustments (*Stock Opname* & *Stock Adjustments*) directly change asset values (`1130`) and expense accounts in the general ledger. Both **Stock Opname** and **Stock Adjustment** submissions must be reviewed and approved by a **Branch Manager** or **Tenant Admin** in the **Approval Inbox**.
- **Q: Why can't I verify asset depreciation ("Depreciation Schedule") or approve asset disposals?**
  - **A:** You manage physical assets and maintenance on-site. Monthly depreciation verification and Net Book Value checks (**Verify NBV**) belong to the **Branch Accountant**, while final approval belongs to the **Branch Manager** or **Tenant Admin**.
- **Q: Why can't I click "Receive" on an `IN_TRANSIT` Branch Transfer?**
  - **A:** The system prevents the person who clicked **Dispatch** from receiving the same transfer, and only staff at the **Destination Branch** can receive it.
- **Q: Why doesn't "Branch Transfer" appear in my sidebar?**
  - **A:** **Branch Transfer** is hidden automatically when the workspace is on a **Trial** plan or lacks an active destination branch or transfer feature.
- **Q: Why can't I close a conflict between Stock Opname and offline POS sales?**
  - **A:** Reconciling conflicts between offline POS transactions and opname sessions (**Offline Sales vs. Stock Opname Conflicts** at `/pos?tab=quarantine`) belongs to the **Branch Accountant** or **Branch Manager**.

---

## 7. Tips & Common Mistakes

- **Always enter the Delivery Note on a GRN:** Supplier delivery note numbers help the **Branch Accountant** and auditors trace physical receipts during 3-way match discrepancies.
- **Separate good and damaged items on GRNs:** Never lump damaged goods into **Accepted Good Qty**—enter them in **Damaged / RTV Qty** so salable stock stays accurate.
- **Set Multi-UoM conversions carefully:** Confirm that **Base UoM** is the smallest unit (such as `Pcs` or `Gram`) before adding `Box` or `Carton` conversions, since stock valuation calculates in the base unit.
- **Check workspace subscription status:** In **Suspended (Read-Only)** or **Hard Suspended**, posting GRNs, DOs, Opnames, or Transfers is disabled until the Owner restores the subscription.

---

← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
