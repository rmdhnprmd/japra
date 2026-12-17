# Cross-Role Workflows (Who Hands Off to Whom)

JapraERP enforces **Segregation of Duties (SoD)**: no single person executes a process end to end. Every transaction passes an independent reviewer to catch errors and prevent fraud early.

This guide summarizes the 4 core workflows that span multiple roles.

---

## 1. Purchasing Workflow (Procure-to-Pay)

From purchase requests and vendor quotes to goods receipt, 3-way match, purchase returns/`1125` credit, and AP disbursements.

```mermaid
flowchart LR
  PUR["1. Purchasing Staff<br/>Create PR / RFQ or Purchase Order"] -->|"Submit for approval"| APR["2. Branch Manager / Owner<br/>Approve PR / PO in Approvals"]
  APR -->|"PO approved"| WHS["3. Warehouse Staff<br/>Receive physical goods (GRN)"]
  WHS -->|"Stock & GRN recorded"| PUR2["4. Purchasing Staff<br/>Draft Supplier Bill"]
  PUR2 -->|"Submit for 3-Way Match"| ACC["5. Branch Accountant<br/>Verify 3-Way Match & Pay AP"]
  ACC -.->|"DP PO / Overpayment / Multi-Bill"| CRD["AP Payments & Credit 1125<br/>Apply Credit FIFO to Bills"]
  PUR2 -.->|"Return / Adjustment (Debit Note)"| DN["Branch Manager / Warehouse / Accountant<br/>Approve, Dispatch Return & Post Adjustment"]
```

### Key Handoffs
- **Replenishment & PR / RFQ → PO (Optional):** When branch stock drops below reorder points in **Inventory → Replenishment** (`/inventory/replenishment`), [Warehouse Staff](06-warehouse-staff.md) / [Purchasing Staff](05-purchasing.md) / [Branch Manager](03-branch-manager.md) can generate a **Draft PR** (or **Draft Transfer** between branches) in one click. [Purchasing Staff](05-purchasing.md) can also start from a **Purchase Requisition (PR)** (`/purchasing/requisitions`), convert it to an **RFQ** (`/purchasing/rfqs`) to compare quotes before clicking **Award & Create PO**, or create a **Purchase Order (PO)** directly.
- **PO → GRN:** [Purchasing Staff](05-purchasing.md) creates the PO but **cannot** record goods receipt. [Warehouse Staff](06-warehouse-staff.md) inspects physical goods and creates the **Goods Received Note (GRN)**.
- **GRN → Supplier Bill → 3-Way Match → AP Payments:** After goods arrive, [Purchasing Staff](05-purchasing.md) drafts a **Supplier Bill**. The [Branch Accountant](04-accountant.md) runs a **3-Way Match** (PO vs. GRN vs. Bill) before paying single bills at `/finance/ap/[id]` or multi-bill disbursements / **Supplier Deposits (DP PO)** in **Purchasing → AP Payments** (`/purchasing/payments`).
- **Debit Notes & Supplier Credit (`1125`):** For purchase returns or bill reductions, [Purchasing Staff](05-purchasing.md) submits a **Debit Note** (`/purchasing/debit-notes`) → approved in Approvals → [Warehouse Staff](06-warehouse-staff.md) runs **Dispatch Return** (for physical returns) → [Branch Accountant](04-accountant.md) runs **Post Adjustment**. Overpayments, PO deposits, and Debit Note surpluses collect in **Supplier Credit (`1125`)** for FIFO **Apply Credit** onto future bills.
- **Approval:** If a PR, PO, Debit Note, or payment exceeds the branch `Manager Limit`, approval escalates automatically to the **Owner (Tenant Admin)** or **Co-Admin**.

> [!NOTE] Non-stock business units (Services / Agency)
> Service units that disable the Inventory module skip the Warehouse Staff GRN step because they receive no physical stock.

---

## 2. Sales Workflow (Order-to-Cash)

From quoting a price to verifying collected receivables.

```mermaid
flowchart LR
  SLS["1. Sales Staff<br/>Create Quotation & Sales Order"] -->|"Submit SO (if approval needed)"| APR["2. Branch Manager / Owner<br/>Approve SO / Credit Limit"]
  APR -->|"SO approved"| WHS["3. Warehouse Staff<br/>Ship goods (Delivery Order)"]
  WHS -->|"Goods delivered"| ACC["4. Branch Accountant<br/>Issue Sales Invoice"]
  ACC -->|"Payment received"| ACC2["5. Branch Accountant<br/>Record Receipt / Verify AR"]
  ACC2 -.->|"Overpayment / DP / Post-paid CN"| CRD["Credit Balance 2115<br/>Apply Credit or Refund"]
  CRD -.->|"Request Customer Refund"| APR2["Branch Manager / Owner<br/>Approve Refund in Approvals"]
```

### Key Handoffs
- **SO → Invoice:** [Sales Staff](08-sales-staff.md) handles **Quotations** and **Sales Orders**, while **Invoices** and **Receipts** stay hidden from them. The [Branch Accountant](04-accountant.md) (or Branch Manager when needed) issues commercial **Sales Invoices**.
- **Returns / Price Adjustments:** When a customer returns goods or disputes a charge, [Sales Staff](08-sales-staff.md) drafts a **Credit Note** (`/sales/credit-notes`), which an independent reviewer ([Branch Manager](03-branch-manager.md) / [Accountant](04-accountant.md)) approves and posts. If the source invoice was already paid, any excess automatically routes to **Customer Credit Balance (`2115`)**.
- **Collections, Multi-Invoice Receipts & Deposits (DP):** The creator of an SO or Invoice cannot verify its payment collection. [Branch Accountant](04-accountant.md) records single-invoice receipts, multi-invoice lump-sum settlements, and **Customer Deposits (DP)** before invoicing in **Sales → Receipts** (`/sales/receipts`).
- **Overpayment (`2115`), Apply Credit & Customer Refunds:** Payment surpluses, post-paid Credit Note remainders, and deposits pool into **2115 Customer Credit Liability** (tracked at `/sales/customers/[id]`). The Accountant can **Apply Customer Credit** (FIFO) directly onto open invoices, or submit a **Customer Refund** (`RFD-...`) to **Branch Manager / Owner** approval before any bank disbursement posts.

---

## 3. Payroll Workflow

Three-stage separation (prepare → verify → final approve & disburse) plus role-based sub-batches.

```mermaid
flowchart LR
  HR["1. HR & Payroll<br/>Prepare Payroll Run Draft"] -->|"Verify calculations, BPJS, PPh 21"| ACC["2. Branch Accountant<br/>Verify Payroll"]
  ACC -->|"Submit for final approval"| OWN["3. Owner / Co-Admin<br/>Final Approval in Approvals"]
  OWN -->|"Final approved"| DISB["4. Owner / Co-Admin<br/>Disburse Payroll"]
```

### Three Automatic Sub-Batches
When **HR & Payroll** drafts a payroll run, the system splits employees into three groups:
1. **Regular Staff** — standard branch employees.
2. **Executive Officer** — branch managers and executive officers.
3. **Owner Payroll** — business owner compensation.

> [!IMPORTANT] Special Payroll Rules
> - **HR & Payroll** cannot set or edit **Executive Officer** or **Owner** pay lines, nor edit their own pay line.
> - **Branch Accountant** verifies regular staff calculations; **Owner / Co-Admin** holds **Payroll Final** approval and **Disburse** authority.
> - When a company has multiple Admins (Owner + Co-Admin), the **Co-Admin** must approve **Owner Payroll** (the Owner cannot approve their own pay).

---

## 4. Cashier & POS Workflow (Point of Sale)

Integration between the cashier app (`web-pos`) and oversight in `web-erp`.

```mermaid
flowchart LR
  BM["1. Branch Manager<br/>Pair terminal & set shifts"] -->|"Terminal ready"| KSR["2. POS Cashier<br/>Open Shift, record float & sales"]
  KSR -->|"Normal / offline sales"| KSR2["3. POS Cashier<br/>Close Shift & print Z-Report"]
  KSR -.->|"Needs Void / Refund"| PIN["Branch Manager<br/>Enter 6-digit Manager PIN"]
  KSR2 -.->|"Problematic offline batch (Quarantine)"| REC["Branch Manager / Accountant<br/>Reconcile in POS menu (web-erp)"]
```

### Key Handoffs
- **Sign-In & App:** [POS Cashiers](10-kasir-pos.md) work in the separate cashier app (`web-pos`) using a **Staff ID** and **POS PIN** (or password).
- **Voids & Refunds:** Cashiers cannot cancel transactions unilaterally; a [Branch Manager](03-branch-manager.md) must enter their **6-digit Manager PIN**.
- **Cashier Unavailable:** The [Branch Manager](03-branch-manager.md) can run **Force Close Shift** or activate a temporary **Cover Shift** (up to 12 hours) under **Point of Sale → Terminals & Cover Shift** in `web-erp`.
- **Internet Outages:** The device stores sales locally and syncs once online. If discrepancies or anomalies send a batch to **Quarantined Batches**, the [Branch Manager](03-branch-manager.md) or [Branch Accountant](04-accountant.md) reconciles it in `web-erp`.

---

## Approval Routing Summary

Where does a document go when you click **Submit for approval**?

| Document Condition | Approval Level | Decision Maker |
| --- | --- | --- |
| Branch transaction (PR, PO, SO, Debit Note, Journal, Opname, Stock Adjustment) within **Manager Limit** with an independent reviewer | Level 1 (`PENDING`) | Branch **Manager** (or delegated Deputy) |
| Amount exceeds branch **Manager Limit** | Level 2 (`ESCALATED`) | **Owner (Tenant Admin)** or **Co-Admin** |
| Amount exceeds workspace **Hard Cap** | Level 2 (`ESCALATED`) | **Owner / Co-Admin** (may be blocked under Strict/Moderate Controls & SoD profiles) |
| No independent **Branch Manager** in the branch (e.g., the BM created the document) | Level 2 (`ESCALATED`) | **Owner / Co-Admin** |
| **Payroll Final** or **Reopen Accounting Period** | Level 2 (`ESCALATED`) | **Owner / Co-Admin** (Period Reopen requires 2FA + Online PIN + verified Auditor Email) |
| **Customer Refund (`CUSTOMER_REFUND`)** | Level 1 (`PENDING`) / Level 2 (`ESCALATED`) | **Branch Manager** (≤ *Manager Limit*) or **Owner / Co-Admin** (> limit; individual review only, no *Bulk Approve*) |

---

← Back to [Table of Contents](README.md) · See also [FAQ: Why Can't I…?](faq-kenapa-tidak-bisa.md)
