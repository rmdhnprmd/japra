# POS Cashier

## 1. Who You Are

You are a frontline cashier handling daily sales directly in **web-pos** (the cashier PWA isolated from the back-office ERP). You open and close cashier shifts (generating a *Z-Report* at shift close), process cash and non-cash sales, hold bills temporarily, and sync data after working offline.

> [!NOTE]
> Permissions in this guide reflect **default** settings. The Owner (*Tenant Admin*) or Co-Admin can customize role permissions in `web-erp` under **Workspace → Roles & Permissions**. Pure cashier accounts cannot access the `web-erp` sidebar or back-office pages.

---

## 2. How to Sign In

Sign in directly through `web-pos` (`/login`), **not** through email in `web-erp`. You need no work email address; sign in with your **Staff ID** and **6-digit POS PIN** (or account password).

1. Open **web-pos** on a cashier tablet or computer already paired to your branch.
2. On the login page, select the **Cashier Staff ID** tab.
3. Enter your **Workspace Slug** (e.g., `kopinusantara`) and **Cashier Staff ID** (e.g., `KSR-01`), then choose your **Credential Method**:
   - **POS PIN (6 digits)** *(default for cashiers)*, or
   - **Account Password**.
4. Click **Sign In as Cashier**.
5. **If an unpaired-device warning appears**: a Branch Manager or Owner must pair each new cashier device to the branch once. Ask your Branch Manager or Owner to open the **Manager / Admin Email** tab on the same screen (or click **Launch Cashier Terminal (PWA)** under **Point of Sale** in `web-erp`), sign in, enter the **Terminal Name** and **Branch Manager POS PIN (6 digits)** (or 6–8 digit *Tenant Admin Online PIN*), and click **Pair Device Now**.
   - If the workspace is in **Trial** mode, click **Open SANDBOX-POS-01 (Trial Mode)** to test the sandbox terminal.
   - After pairing succeeds, the screen displays a 16-character **EOEK** (*Emergency Offline Export Key*). Ask your Manager to record it as the offline emergency backup key.
6. **Switching Cashiers Offline & Lock Screen**:
   - If the screen locks after inactivity (*Idle Lock*), enter your **6-digit PIN** and click **Unlock**.
   - To switch cashiers without internet, click **Switch Cashier** and choose **Switch Cashier (Offline Mode)** from the list of branch staff whose PIN verifiers are cached on the device (requires at least one prior online sync).

---

## 3. Menus You Will See

The `web-pos` app provides dedicated cashier navigation (left sidebar/drawer and top bar):

| Menu | Sub-menu / Route | Purpose |
| --- | --- | --- |
| **Register** *(shortcut `F2`)* | `/pos/register` | Main sales screen: search or scan products, manage multi-tab orders, add item notes, apply bill discounts, link CRM customers, and process payments |
| **Held Bills** | `/pos/held-bills` | View, resume, or delete temporarily held customer bills |
| **Receipt History & Returns** | `/pos/orders` | Reprint thermal receipts, submit **Void Receipt** (active shift, requires Manager PIN), and submit **Request Return** (cross-shift, online only) |
| **Shift & Cash Drawer** | `/pos/shift` | Open a shift with starting float, record **Cash In** / **Cash Out**, print **X-Report** (mid-shift summary), and close the register (*Blind Cash Count*) |
| **Sync Queue & Backup** | `/pos/sync-queue` | Monitor receipts and shifts awaiting sync, trigger **Sync Queue**, check remaining offline quota (72 hours / 8 shifts), and download `.japra-pos-backup` files |

The top bar shows your connection status—**Online · Synced**, **Syncing**, or **Offline**—along with **Lock Screen** and **Switch Cashier** buttons.

---

## 4. Core Workflows

### 4.1 Opening a Cashier Shift (Starting Float)

You **cannot** complete payments on the Register screen until a shift has **ACTIVE SHIFT** status.

1. Open **Shift & Cash Drawer** (`/pos/shift`), or click **Open Shift** on the Register warning banner.
2. Count the starting cash in the drawer and enter the round amount in **Starting Cash Drawer Float (Rp)**.
3. Click **Open Register**.
4. The system redirects you to **Register** (`/pos/register`) with an active shift.

### 4.2 Serving Transactions & Payment Methods

1. On **Register** (`/pos/register`), find products via the search bar or barcode scanner (press `F2` to focus search) or filter by category.
2. Click a product or **+ Add** to add it to the cart. In the right-hand cart panel:
   - Choose the order type: **Direct**, **Dine-in**, **Takeaway**, or **Delivery**, and enter an optional **Table / Queue No.**
   - Adjust quantity, pick a unit of measure (*UoM*) if the product supports multiple units, or add an item note (*Note*).
   - *(Optional)* Enter a **Bill Discount (Rp)**. While offline, discounts cap at **10% per transaction** and **Rp 300,000 total per shift**.
   - *(Optional)* Click **Hold** (`F4`) to save the bill to **Held Bills**, or **+ New Order** to serve another customer in a separate tab.
3. Click **Process Payment** (`F9`) to open the **Cashier Payment** modal and choose a payment method:
   - **Cash (`CASH`)**: enter **Cash Received** (or click **Exact Amount**), verify **Change**, and click **Complete Payment**.
   - **Dynamic QRIS (`QRIS`)**: available **Online** only. Click **Show QRIS Code** and let the customer scan the QR code before the **03:00** timer expires. If the connection drops while awaiting confirmation, click **Check QRIS Status** first; click **Cancel QRIS & Pay Cash** only if the customer switches to cash.
   - **Debit Card (`DEBIT_CARD`)**: process the customer's card on the branch EDC terminal, then confirm payment in `web-pos`.
   - **Bank Transfer (`TRANSFER`)**: verify the transfer receipt to the branch bank account, then confirm payment.
4. After checkout completes, print the thermal receipt from the success screen or later from **Receipt History & Returns**.

### 4.3 Using CRM & Loyalty Points (If Enabled)

If your workspace enables **CRM & Loyalty** (Business plan and above) and the terminal is **Online**:

1. In the cart panel on `/pos/register`, click the customer search field (**Search CRM customer or phone number**).
2. Type at least 2 characters (name, phone number, or customer code) and select the customer from the list.
3. The customer's name and point balance (e.g., `120 points`) attach to the bill before you click **Process Payment**.
4. While offline, CRM customer search stays disabled (*CRM point lookup requires internet*), and transactions record as **Walk-in Guest**.

### 4.4 Void Receipt (Same-Shift Void) & Request Return (Cross-Shift Refund)

1. **Void Receipt (Active Shift)**:
   - Open **Receipt History & Returns** (`/pos/orders`), stay on the **Active Shift (Void)** tab, locate the receipt, and click **Void Receipt**.
   - Ask the **Branch Manager** to enter their **Branch Manager POS PIN (6 digits)** directly, enter a **Void Reason** (at least 3 characters), and click **Confirm Void**.
   - While **Offline**, the terminal verifies the PIN locally (*PBKDF2*) and limits voids to **3 receipts** or **Rp 200,000 total per shift**.
2. **Request Return (Closed Shift / Cross-Shift)**:
   - Open **Receipt History & Returns** (`/pos/orders`), switch to **Shift History & Returns** (requires **Online**), and click **Request Return** on a synced receipt.
   - Set each item's condition (**Resellable (Available Stock)** or **Damaged / Move to Quarantine**), select the **Refund Method** (**Cash from Drawer**, **Automatic Xendit Refund**, or **Manual Bank Transfer**), enter a reason (at least 5 characters), and click **Submit for Admin Approval** (reviewed by the Owner in `web-erp`).

### 4.5 Working Offline & Syncing

1. When internet drops, the indicator switches to **Offline**. You can still open shifts, record sales (`CASH`, `DEBIT_CARD`, `TRANSFER`), hold bills, and process voids within the offline quota. The terminal stores all data locally (*IndexedDB*).
2. **Offline quota limit (72-hour *lease*)**: the device can operate offline for up to **72 hours** after the last sync or up to **8 closed offline shifts**. Warnings appear as you approach the limit. After **168 hours (7 days)** offline without syncing, the terminal triggers a **hard lock** to prevent stock and accounting discrepancies.
3. **Device Clock Calibration**: if the device clock shifts backward by more than 5 minutes or drifts far from server time, the **Invalid Device Clock** screen blocks access. Reconnect to the internet, or ask your Branch Manager to enter their **Branch Manager POS PIN (6 digits)** and **16-character EOEK**, then click **Calibrate Clock & Unlock**.
4. **Sync & Emergency Backup**:
   - Once internet returns, the queue syncs automatically. You can also open **Sync Queue & Backup** (`/pos/sync-queue`) and click **Sync Queue**.
   - If an extended outage locks the device, go to the same page, enter the **16-character device EOEK** (from your Manager), click **Download Backup File** to export an encrypted `.japra-pos-backup` file, and hand it to your Branch Manager or Admin for import into `web-erp`.

### 4.6 Drawer Cash Movements, Closing Shift (*Blind Cash Count*), & Z-Report

1. **Cash In / Cash Out** (optional during an active shift): in **Shift & Cash Drawer** (`/pos/shift`) under **Operational Cash Drawer Movements**, choose **Cash In** (e.g., adding small change) or **Cash Out** (e.g., buying plastic bags), enter the **Amount (Rp)** and **Notes**, and click **Record Movement**.
2. **Printing an X-Report (Mid-Shift Summary)**: in the top card of **Shift & Cash Drawer**, click **Print Shift Summary** to print an interim report before closing.
3. **Closing the Shift (*Blind Cash Count*)**:
   - Under **Close Register (Blind Physical Count)**, count all physical cash in the drawer **without viewing the system balance** to keep the count objective.
   - Enter the total in **Total Physical Cash in Drawer (Rp)**.
   - Choose a **Cash Variance Treatment** in case a discrepancy appears: **Variance Expense / Other Income** or **Cashier Shortage Receivable (PP 36/2021)**.
   - Add optional **Shift Closing Notes**, then click **Close Register & Generate Z-Report**.
   - The shift closes and records the **Z-Report** on the server (or queues it if offline for final calculation on sync). Branch Managers and Accountants can view the full shift-close report (*Expected*, *Actual*, and *Variance*) in `web-erp` under **Point of Sale → Closing & Z-Reports** (`/pos?tab=orders`).

---

## 5. Handoffs with Other Roles

- **Before You (Upstream)**:
  - **Branch Manager / Owner** pairs the POS device, issues the EOEK, configures the product catalog and prices in ERP, and creates your **Staff ID** and **POS PIN**.
- **After You (Downstream)**:
  - **Branch Manager** enters the **Manager POS PIN** for voids and clock calibration, force-closes shifts if you are unavailable, and resolves failed syncs or `.japra-pos-backup` imports.
  - **Owner** approves or rejects **Cross-Shift Return** requests.
  - **Accountant** reviews **Z-Reports**, cash *variances*, and automated sales journals, and reconciles quarantine batches or *Stock Opname* conflicts with offline sales.

---

## 6. Why Can't I…?

**Q: Why can't I sign in to `web-erp` or see the Sales, Purchasing, and Inventory menus?**
A: Pure **POS Cashier** accounts run exclusively on `web-pos` without the ERP sidebar so the register stays fast, simple, and compliant with Segregation of Duties (**SoD**).

**Q: Why is the Process Payment button disabled or showing "Cashier Shift Not Opened"?**
A: You must open a shift in **Shift & Cash Drawer** (`/pos/shift`) with a **Starting Cash Drawer Float (Rp)** before accepting any payment.

**Q: Why is Dynamic QRIS disabled or failing to display a QR code?**
A: **Dynamic QRIS** requires a live server connection (**Online**). When **Offline**, accept **Cash**, **Debit Card** (EDC), or **Bank Transfer** instead.

**Q: Why is CRM customer search disabled, showing only "Walk-in Guest"?**
A: CRM customer lookup and loyalty balances require an active internet connection (**Online**) and the **CRM & Loyalty** add-on enabled on Business plans or higher.

**Q: Why can't I give more than a 10% discount or void another receipt while offline?**
A: To prevent abuse offline, the system caps **Offline Discounts** at **10% per transaction** (**Rp 300,000 max per shift**) and **Offline Voids** at **3 receipts** or **Rp 200,000 per shift**. Wait until you are back online for larger amounts.

**Q: Why can't I void a receipt from yesterday or a closed shift?**
A: **Void Receipt** applies only to the current **ACTIVE SHIFT**. For closed shifts, use **Request Return** (online only) for Owner review and approval.

**Q: Why don't I see the "Activate Manager Cover Shift" button on Shift & Cash Drawer?**
A: *Cover Shift* (up to 12 hours) appears only when a **Branch Manager** or **Owner** signs in to the POS terminal, not a regular Cashier account.

---

## 7. Tips & Common Pitfalls

- **Never change the device clock**: setting the tablet date or time back more than 5 minutes triggers a clock-calibration lock that requires a Manager PIN and EOEK to unlock.
- **Sync before hitting the 72-hour / 8-shift limit**: watch the status card in **Sync Queue & Backup** (`/pos/sync-queue`) so the terminal never locks after 7 days offline.
- **Check QRIS status before canceling during a drop**: click **Check QRIS Status** before **Cancel QRIS & Pay Cash** so the customer is never charged twice.
- **Count drawer cash carefully at shift close**: *Blind Cash Count* hides the expected balance while you enter physical cash. Shortages assigned to **Cashier Shortage Receivable (PP 36/2021)** record as a staff payroll deduction claim.
- **Report a forgotten PIN to your Branch Manager immediately**: your Branch Manager can reset your 6-digit POS PIN in `web-erp`, and you will set a new PIN on your next sign-in.

---

← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
