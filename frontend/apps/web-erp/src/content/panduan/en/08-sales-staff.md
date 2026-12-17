# Sales Staff

## 1. Who You Are

You handle daily commercial sales operations: managing B2B customer records, issuing **Quotations**, creating and submitting **Sales Orders** (**SO**), submitting **Credit Note** drafts, checking stock availability, and—when add-on modules are active—managing loyalty and promos in **CRM & Loyalty** and monitoring marketplace orders in **Sales Channels**.

This guide covers the default permissions for the **Sales Staff** role. The Owner (*Tenant Admin*) or Co-Admin can customize your permissions in workspace role settings.

## 2. How to Sign In

- Open the ERP web app (`web-erp`) at `/login`.
- Sign in on the **Email Sign-In** tab with your work email and password (and enter your 6-digit 2FA code if required by your organization).
- Use email sign-in only; the **Staff ID** tab serves POS Cashiers and Warehouse Staff without email, and the cashier app (`web-pos`) is restricted to POS roles.

## 3. What You See in the Menu

Sidebar menus appear dynamically based on your default permissions and active branch modules.

| Menu | Sub-menu | Purpose |
| :--- | :--- | :--- |
| **My Submissions** | **Active** (`/approvals?tab=my_submissions`) | Track your submissions awaiting approval (credit or special-discount SOs, credit limit proposals, Credit Notes). |
| **My Submissions** | **History** (`/approvals?tab=history`) | View approval decisions on your past submissions. |
| **Dashboard** (`/dashboard`) | — | View branch sales performance and activity summaries. |
| **Sales** | **Quotations** (`/sales/quotations`) | Create, send, cancel drafts, and convert quotations into Sales Orders. |
| **Sales** | **Sales Orders** (`/sales/orders`) | Create, edit drafts, cancel drafts, and submit Sales Orders. *(The **Invoices** and **Receipts** menus are hidden by design — see Section 6.)* |
| **Sales** | **Credit Notes** (`/sales/credit-notes`) | Create and submit credit note drafts against sales invoices for returns or price adjustments. |
| **Sales** | **Customers** (`/sales/customers`) | Manage B2B customer profiles, view **Customer Credit Balance (`2115`)** (read-only), and submit credit limit change requests (**Propose limit**). |
| **Inventory** *(if active)* | **Products** (`/inventory/products`) | View the product catalog, units of measure (UoM), and available stock in read-only mode. Appears in inventory-enabled business units (Retail/Manufacturing). |
| **Inventory** *(if active)* | **Valuation & Aging** (`/inventory/reports`) | View inventory valuation and stock aging reports in read-only mode. |
| **Inventory** *(if active)* | **Batch, Expiry & Bins** (`/inventory/warehouse`) | View batch numbers, expiration dates, and bin locations in read-only mode. |
| **CRM & Loyalty** *(Add-on, Business+ plans)* | `/crm` | Manage loyalty point accounts, member tiers, promo vouchers, and customer activity/follow-up logs. Appears only when the **CRM** add-on is active on a plan above Basic. |
| **Sales Channels** *(Add-on, Business+ plans)* | `/sales-channels` | Monitor marketplace stores (Shopee, Tokopedia, TikTok Shop), set stock safety buffers, and resolve orders held for unmapped SKUs. Appears only when the **Sales Channels** add-on is active on a plan above Basic. |

## 4. Core Workflows

### A. Setting Up Your Digital Signature

The **Sales Staff** role requires a digital signature for quotations and sales orders.

1. When you open the creation form for a Quotation (`/sales/quotations/create`), Sales Order (`/sales/orders/create`), or Credit Note (`/sales/credit-notes/create`), check the summary panel on the right. If no signature is saved yet, a **Digital signature not set** box displays a **Set Up Signature in Settings →** link.
2. Click that link to open `/profile/security?tab=signature` (**Digital Signature** tab).
3. Upload a signature image or draw directly on the canvas, then save.
4. Once saved, your signature auto-attaches to every **Quotation**, **Sales Order**, and **Credit Note** you create or send, and appears in the **Signatures & Dispatch** card on document detail pages.

### B. Managing Customers & Credit Limits

Open **Sales → Customers** (`/sales/customers`).

1. Click the create button (`/sales/customers/create`) to add a B2B customer profile (code, name, PIC, location, contact details, NPWP, and payment terms).
2. In the customer list, open the action menu (`⋮`) on a customer row to:
   - **Open details**: view the customer profile and transaction history.
   - **Edit customer**: update customer details.
   - **Propose limit**: request a credit limit change. The new limit takes effect only after a manager approves the request in **Approval Inbox**.
   - **Delete customer**: soft-delete a customer with no active documents. Restore deleted records from the *Deleted* tab via **Restore customer**.

### C. Creating, Sending, & Converting Quotations

Open **Sales → Quotations** (`/sales/quotations`).

1. Click the create button (`/sales/quotations/create`).
2. Select the branch (if you hold *All Branches* access), choose **Customer**, set **Valid Until**, add SKU line items (quantity, UoM, unit price, discount, and PPN/VAT), and enter **Quotation Terms** if needed.
3. On the right (**Quotation Summary**):
   - Click **Save as Draft** to save as `DRAFT`.
   - Click **Save & Mark as Sent** to save and mark as `SENT`.
4. From the detail page or list action menu (`⋮`):
   - On `DRAFT`: choose **Edit Draft**, **Mark Sent**, **Send Email**, **Send WhatsApp**, **Print / PDF**, or **Cancel Draft** (permanently sets `CANCELLED`, locking edits and conversion).
   - On `SENT`: choose **Mark Accepted** (`ACCEPTED`).
   - On `DRAFT`, `SENT`, or `ACCEPTED`: click **Convert to SO** to generate a **Sales Order** draft from the quotation.

### D. Creating, Submitting, & Cancelling Sales Order Drafts

Open **Sales → Sales Orders** (`/sales/orders`).

1. Open `/sales/orders/create` or convert an existing Quotation.
2. Select **Customer**, set **Payment Terms** (`CASH` or `CREDIT`), add SKU line items, and check any applicable special discount option.
3. On the right (**Sales Order Summary**):
   - **Save as Draft**: saves the SO as `DRAFT` without reserving branch stock.
   - **Save & Confirm Order** *(for `CASH` orders without special discounts)*: confirms the order immediately and reserves branch stock.
   - **Save & Submit for Approval** *(for `CREDIT` orders or orders with special discounts)*: routes the SO to **Approval Inbox** (`PENDING_APPROVAL`) for Branch Manager or Owner review.
4. If submission stops because the order exceeds the customer's credit limit, click **Escalate Credit Override** to route an override request to an authorized approver.
5. To cancel an SO still in `DRAFT`, open the action menu (`⋮`) or detail page and click **Cancel Draft** (sets `CANCELLED` before stock reservation occurs).

### E. Creating & Cancelling Credit Note Drafts

Open **Sales → Credit Notes** (`/sales/credit-notes`).

1. Open `/sales/credit-notes/create`.
2. Select a source **Sales Invoice** with a remaining **Creditable Balance**, enter **Credit Reason**, and add return or price-adjustment line items along with condition details (*Physical Goods Return* or *Price Adjustment*).
3. Click **Save as Draft** (`DRAFT`) or **Save & Submit for Approval** (`PENDING_APPROVAL`).
4. While the document remains in `DRAFT`, you can choose **Edit Draft**, **Submit for Approval**, or **Cancel Draft** (cancels the draft and releases the reserved creditable balance on the source invoice).
5. After **Approval Inbox** approval (`APPROVED`), **Warehouse Staff** receive returned physical goods and the **Accountant** posts the Accounts Receivable (**AR**) reversal journal. When a Credit Note applies to an invoice that is already paid (partially or in full), any excess automatically moves into the customer's **Customer Credit Balance (`2115`)** so the Accountant can apply it to future invoices or issue a refund.

### F. Managing CRM & Loyalty (Add-on)

Open **CRM & Loyalty** (`/crm`) when enabled for your branch.

1. **Loyalty Accounts**: update customer point balances via **Earn / Redeem / Adjust Points** (choose `Earn`, `Redeem`, `Adjust (+)`, or `Adjust (-)`, then click **Post Points**), and monitor customer accounts and the *Recent Points Ledger*.
2. **Tiers**: create membership levels via **Create Loyalty Tier** → **Add Tier** (tier code, name, minimum spend/points, earn rate, point value, and member discount).
3. **Vouchers**: create promo codes via **Create Voucher / Promo Rule** → **Create Voucher** (percentage or fixed amount, minimum order, maximum discount cap, and minimum tier), then test discount calculations in **Simulate Checkout** → **Validate**.
4. **Activities**: record customer interactions and follow-ups in **Log Customer Activity & Follow-up** (choose channel `WhatsApp`, `Phone Call`, `Email`, `Meeting`, `Follow-up`, or `Retention Note`, fill in **Subject**, **Outcome**, and **Next Follow-up**, then click **Log Activity**).

### G. Managing & Monitoring Sales Channels (Add-on)

Open **Sales Channels** (`/sales-channels`) when enabled for your branch.

1. **Connect & Manage Stores:** click **Connect Store** at the top right to link a marketplace store (Shopee, Tokopedia, TikTok Shop) to a branch, or use **Edit**, **Disconnect / Reconnect**, and `−` / `+` under **Safety Buffer** in **Connected Marketplace Stores** to adjust reserved stock buffers.
2. **SKU Mappings:** click **Map SKU** (or **Remap** on an existing row) to link external marketplace SKUs to internal JapraERP products.
3. **Orders & Holds:** check the **Marketplace Orders & Settlement Queue**; if an order enters `UNMAPPED_SKU_HOLD`, map the product SKU first and click **Re-check Mapping** so processing can continue.

## 5. Handoffs With Other Roles

- **Before You**:
  - **Warehouse Staff / Branch Manager** maintain the product catalog and stock in **Inventory**.
  - **Owner / Branch Manager** approve customer credit limit increases submitted via **Propose limit**.
- **After You**:
  - **Branch Manager / Owner** approve `CREDIT` or special-discount Sales Orders, customer credit limit proposals, and Credit Notes in **Approvals**.
  - **Warehouse Staff** dispatch goods (**Dispatch DO**) for confirmed Sales Orders and receive physical returns from approved Credit Notes.
  - **Accountant** issues sales invoices (**Sales → Invoices & AR**), verifies AR payments, posts Credit Note reversals (**Post AR Reversal GL**), and reconciles **Sales Channels** settlements.

## 6. Why Can't I…?

- **Q:** Why are **Invoices** and **Receipts** missing under the **Sales** menu?
  - **A:** Segregation of Duties (**SoD**) separates sales creation from billing and cash handling. The user who creates quotations and Sales Orders (**Sales Staff**) cannot issue commercial **Invoices**, record **Receipts / Deposits (DP)**, **Apply Customer Credit**, request **Customer Refunds**, or verify **AR** collections. **Invoices** and **Receipts** are handled by the **Accountant** (and monitored by **Owner / Co-Admin** and **Branch Manager**). You can still view customer credit balances in read-only mode on **Sales → Customers**.
- **Q:** Why can't I approve credit Sales Orders, special discounts, credit limits, or Credit Notes that I created?
  - **A:** Anti-self-approval rules block creators from approving their own submissions. Track progress in **My Submissions** while a **Branch Manager** or **Owner / Co-Admin** reviews them.
- **Q:** Why is **Dispatch DO** missing on a Sales Order detail page?
  - **A:** Physical stock dispatch (*Delivery Order*) belongs to **Warehouse Staff** (or **Branch Manager**) to separate shipping records from sales.
- **Q:** Why don't **Stock Movements**, **Stock Opname**, or **Branch Transfer** appear under **Inventory**?
  - **A:** Default **Sales Staff** permissions grant read-only access to **Products** and **Batch, Expiry & Bins** for sales checks. **Warehouse Staff** and **Branch Manager** manage stock movements.
- **Q:** Why are **CRM & Loyalty** or **Sales Channels** missing from my sidebar?
  - **A:** Both are **Add-on Modules** excluded from the **Basic** plan; they appear only when included in your workspace plan and enabled for your branch.
- **Q:** Why do **Edit Draft** and **Cancel Draft** disappear after I submit a document?
  - **A:** Draft editing and cancellation apply only to `DRAFT` documents. Submitted documents advance through the approval flow or require a **Credit Note** once invoiced.

## 7. Tips & Common Mistakes

- Set up your **Digital Signature** at `/profile/security?tab=signature` before creating Quotations or Sales Orders.
- Check stock in **Inventory → Products** before clicking **Save & Confirm Order** or **Save & Submit for Approval** to prevent stock reservation failures.
- Submit **Propose limit** early for B2B customers who place frequent large credit orders so SO submissions are not delayed.
- Use **Cancel Draft** on abandoned Quotations, SOs, or Credit Notes to keep your queue clean and release any reserved creditable balance on source invoices.

---
← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
