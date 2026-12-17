# Start Here — Owner Onboarding Guide

This guide walks you through setting up a JapraERP workspace from scratch: signing up for a Trial, completing the onboarding wizard, configuring branches and team members, securing your account, and signing in by role.

---

## 1. Sign Up for a Trial & Complete Onboarding (14 Days)

### Sign-up steps (`/signup`)
1. Open `/signup`.
2. Enter your **Full name**, **Work email**, **WhatsApp or phone** (`+62`), and **Password**.
   - **1 Email = 1 Tenant**: each email address registers to one JapraERP workspace.
   - Owner passwords require at least **10 characters** with uppercase, lowercase, numbers, and symbols.
3. Check the data-processing consent box (UU PDP), then click **Start 14-Day Free Trial**.
4. The system creates a 14-day Trial workspace (no credit card required) and opens `/onboarding`.

### Onboarding wizard steps (`/onboarding`)
The wizard spans **7 steps** (or **6 steps** for UMKM fast setup). If you leave mid-way, your next sign-in resumes from the last saved step.

1. **Step 1 — Company profile & security PIN**
   - Choose your legal entity type, which sets your default **SoD** (*Segregation of Duties*) profile:
     - **UMKM (Sole Proprietor)**: defaults to `LIGHT` SoD. Offers **I approve branch transactions myself (1-Approver Fast Setup)**, which sets defaults to Rp 10 million / Rp 50 million hard cap and skips Step 5.
     - **CV (CV Partnership)**: defaults to `STRICT` SoD.
     - **PT (PT Corporation)**: permanently locked to `STRICT` SoD.
   - Enter **Legal company name**, **Brand name**, and **Workspace slug** (`japra.com/<slug>`, used by staff signing in without email).
   - Select **Default timezone** (`WIB`, `WITA`, or `WIT`) and create a 6–8 digit **Admin Online PIN** to authorize sensitive actions.
   - Optional: enter **Tax ID (NPWP)** and an **Auditor email** (must differ from the Owner's email).
   - Click **Save & Continue**.

2. **Step 2 — First business unit**
   - Enter **Business unit name** and choose an operating model: **Retail & Trading**, **Professional Services**, **Manufacturing**, or **Agency & Projects** (all four are unlocked during Trial).
   - Click **Save & Continue**.

3. **Step 3 — First branch & timezone**
   - Enter **Branch name**, **Branch code** (e.g., `BR-001`), and **Branch timezone**; optionally add **Street address** and **Phone number**.
   - Check **Load trial sample data** to pre-populate sample products, customers, **POS** (*Point of Sale*) transactions, and journal entries. You can wipe all sample data in one click via **Clear Trial Sample Data** on `/dashboard` during Trial.
   - Click **Save & Continue**.

4. **Step 4 — Modules & branch roles**
   - Review the automatically enabled **Core modules** and **Active branch roles**.
   - Click cards under **Add-on modules** to toggle extras such as **Cashier POS**, **Customer CRM**, **Sales Channels**, **Asset Maintenance**, **BOM & Work Orders**, or **Projects & Timesheets** based on your business unit type.
   - Click **Save & Continue**.

5. **Step 5 — Approval limits & SLAs** *(skipped automatically if you checked 1-Approver Fast Setup)*
   - Pick an approval preset (**Conservative**: Rp 5 million / Rp 25 million; **Moderate**: Rp 10 million / Rp 50 million [recommended]; **Flexible**: Rp 25 million / Rp 125 million; or **Decide Later**: starts at Rp 10 million / Rp 50 million).
   - Standard formula: **Hard Cap = 5 × Manager Limit**. Transactions above the *Hard Cap* require 2FA + Online PIN.
   - Set **Branch Manager SLA** and **Admin Escalation SLA** (1–5 business days) across five transaction types: *Purchase Orders*, *Supplier Bills*, *B2B Credit Sales*, *POS Voids*, and *Stock Adjustments*.
   - Click **Save & Continue**.

6. **Step 6 — Invite your first team member**
   - Invite your first member now via **Work Email** or **Staff ID + 6-Digit PIN** (for Cashiers and Warehouse Staff), then click **Send Invite & Continue**.
   - To explore solo first, click **Skip & Invite Later**.

7. **Step 7 — Review & launch workspace**
   - Verify your configuration summary, then click **Launch Workspace** to open `/dashboard`.

---

## 2. Configure Units & Branches (`/workspace/units`)

Open **Workspace → Units & Branches** (`/workspace/units`) to manage organization structure and branding:

- **Company Profile & Main Logo**: update **Company Display Name** and upload a logo (PNG, JPG, or WEBP, max 2 MB) for documents and POS receipts, then click **Save Changes**. To change the legal entity name, click **Edit Legal Name** (requires **Online PIN**).
- **Add Business Unit**: enter **Business Unit Name**, pick **Business Unit Type** (`Retail`, `Services`, `Manufacturing`, or `Agency`), and click **Save Business Unit**. The `Basic` plan supports only `Retail` and `Services`.
- **Add New Branch**: choose **Business Unit**, enter a unique **Branch Code**, **Branch Name**, **Timezone**, **Tax Scheme** (`PPN` or branch tax scheme), optional address and phone, and select **Active Add-on Modules** allowed for your plan, then click **Save Branch**.
- **Edit / Archive Branch**: click **Edit** on a branch row to update its details, **PO** (*Purchase Order*) and **SO** (*Sales Order*) delivery addresses, timezone, tax scheme, or per-branch **Active Add-on Modules** (**Edit Branch Details**). Click **Archive** to deactivate a branch (blocked if it is the last active branch or holds an `OPEN` POS shift).

Business unit and branch quotas depend on your subscription plan:

| Plan | Max Business Units | Max Active Branches | Max POS Devices / Branch |
| :--- | :--- | :--- | :--- |
| **Trial** | 1 | 1 | 2 (+ `SANDBOX-POS-01`) |
| **Basic** | 2 | 4 | 2 |
| **Business** | 3 | 9 | 5 |
| **Enterprise / Custom** | Per contract (no fixed limit) | Per contract (no fixed limit) | Per contract |

---

## 3. Invite Team Members (`/workspace/members`)

Open **Workspace → Members** (`/workspace/members`) and click **Add Member** to launch the 5-step **Register Member (5 Steps)** form:

1. **Identity & Branch Assignment**: fill in **1. Full Name**, choose **1. Branch Assignment (1 Account = 1 Branch)**, and optionally add **1. Phone / WhatsApp**.
   - **1 Account = 1 Branch**: every branch operational role binds to one active branch. Only **Co-Admin** operates across *All Branches (HQ)*.
2. **Select Roles**: under **2. Select Roles (Built-in / Custom)**, select one or more roles. Check **Grant Export Permission** to let the member export branch CSV/PDF reports.
3. **SoD Conflict Check**: the system checks role combinations automatically. If a combination violates your workspace SoD profile (e.g., pairing `Branch Manager` and `POS Cashier` under `STRICT`), saving is blocked.
4. **Credential Method (`4. Credential Method`)**:
   - **Work Email**: required for **Co-Admin**, **Branch Manager**, **Branch Accountant**, **Purchasing Staff**, **HR & Payroll**, **Sales Staff**, **Project Staff**, and any account receiving approval notifications. **1 Email = 1 Tenant** applies. Initial passwords require at least 8 alphanumeric characters (**Co-Admin** requires at least 10 characters with uppercase, lowercase, numbers, and symbols).
   - **Direct Staff ID (Cashier & Warehouse Staff Only)**: available **only** for **POS Cashier** and **Warehouse Staff** so they need no email address. Enter a workspace-unique **Staff ID** (e.g., `KSR-01`), **Initial Password** (min 8 alphanumeric characters), and **6-Digit POS PIN** (when the role requires a register PIN).
5. **Save**: click **5. Save & Invite Member**. For *Staff ID* accounts, the system displays a temporary credential slip to hand to your staff member.

### Appoint a Deputy Approver (Temporary Delegation)
On the same page, open the **Deputy Approver** tab to delegate temporary approval authority to a trusted branch member (excluding other admins and Cashier-only accounts). Enter the delegation date range, optional special permissions (*Payroll Final* / *Bank Settlement*), and your **Online PIN**.

---

## 4. Assign & Customize Roles (`/workspace/roles`)

- All ten built-in roles (2 workspace admin roles + 8 branch roles) are **Built-in (Immutable)** so Segregation of Duties (SoD) stays intact.
- To customize permissions, open **Workspace → Roles & Permissions** (`/workspace/roles`) and click **Duplicate to Custom Role**. Select a source branch role, name the new role, and adjust permissions while preserving all **9 SoD Task Markers** (`Create`, `Receive`, `Verify`, `Approve`, `Pay`, `Reconcile`, `View`, `Configure`, `Export`).
- Custom role creation is enabled on **Trial**, **Business**, and **Enterprise / Custom** plans (locked on **Basic**).
- To change a member's roles, return to **Workspace → Members**, open the row action menu (`...`), and click **Edit Roles**.

---

## 5. Configure Controls, SoD & Approval Limits (`/workspace/controls`)

Open **Workspace → Controls & SoD** (`/workspace/controls`):

- **Secondary Oversight / Auditor Email**: register an external auditor email distinct from any admin email and enter the verification code until its status reads `VERIFIED`. This address receives high-priority alerts for sensitive changes. Replacing a verified auditor email enforces a **72-Hour Delay**.
- **SoD Profile & Single-Owner Override**:
  - **PT** entities stay permanently locked to **STRICT**.
  - **CV** entities can downgrade to **LIGHT** only with active 2FA, a `VERIFIED` `Auditor Email`, `Online PIN`, and a written reason.
  - On **LIGHT**, you can enable **Single-Owner Override** so the Owner can approve self-submitted transactions up to the **Hard Cap** (requires a `VERIFIED` `Auditor Email`, active 2FA, `Online PIN`, and decision notes of at least 10 characters).
- **Approval Rules (Manager Limit, Hard Cap & Business-Day SLA)**: adjust **Manager Limit**, **Hard Cap**, **Branch SLA**, and **TA SLA** across five transaction types:
  - **Tightening** limits applies immediately **without a PIN** and escalates pending items exceeding the new threshold to Tenant Admin.
  - **Loosening** limits or SLAs requires active 2FA, a `VERIFIED` `Auditor Email`, no active 24-hour PIN cooling period, and your **Online PIN**.

---

## 6. Enable Add-On Modules

JapraERP provides six add-on modules that appear in the sidebar when active on a branch and included in your plan:

1. **Point of Sale** *(included from Trial & Basic)*
2. **Manufacturing** *(Business+ / Trial)*
3. **Projects & Timesheets** *(Business+ / Trial)*
4. **CRM & Loyalty** *(Business+ / Trial)*
5. **Asset & Maintenance** *(Business+ / Trial)*
6. **Sales Channels** *(Business+ / Trial)*

You select add-on modules during **Step 4** of `/onboarding`, and after launch you can also toggle **Active Add-on Modules** per branch inside **Add New Branch** or **Edit Branch Details** (`/workspace/units`) within your subscription limits. New branches inherit default add-ons for their business unit type until customized.

---

## 7. Sign-In & Account Security (`/profile/security`)

Click your profile card at the bottom-left of the sidebar and select **Settings** (`/profile/security`). The page contains **Account Profile** (update display name, avatar, and **Email & Phone Number** for your login email and document PIC contact), **Navigation** (configure up to **4 Quick Navigation shortcuts** synced across desktop sidebar and mobile bar), **Password & 2FA**, **POS & Online PINs**, and **Digital Signature** (for roles that sign documents).

### Customizing Your Dashboard (`/dashboard`)
Every ERP user can click **Customize** at the top-right of `/dashboard` to show, hide, or resize bento widgets and configure **Quick Access** shortcuts. Owners and Branch Managers can also set branch sales targets from the monthly target widget (**Set Monthly Sales Target**).

### Enable 2FA (TOTP)
1. Open the **Password & 2FA** tab.
2. In the **Two-Factor Authentication (2FA TOTP)** card, click **Start 2FA Setup**.
3. Scan the QR code with an authenticator app (Google Authenticator, Authy, or 1Password) or copy the **Manual Secret Key**.
4. Store your **10 Recovery Codes** safely in case you lose your device.
5. Enter the 6-digit code from your authenticator app and click **Verify & Enable**.

> [!IMPORTANT]
> **Tenant Admin** and **Co-Admin** accounts must enable 2FA on paid plans to sign in and must have 2FA active for seven sensitive actions (including loosening *Hard Cap*, reopening locked accounting periods, rotating *Auditor Email*, and activating a paid plan). During **Trial**, you can defer 2FA setup at sign-in.

### Manage Your Online PIN (Tenant Admin & Co-Admin Only)
Open **POS & Online PINs** → **Tenant Admin Online PIN (6–8 Digits)**:
- Use **Change (No Cooling)** when you remember your current PIN—changes take effect immediately without a wait period.
- Use **Reset PIN (24h Cooling)** with your account password if you forget your PIN. This triggers a workspace-wide **24-Hour High-Risk Cooling Period** (blocking high-risk actions for 24 hours) and alerts the *Auditor Email*.

---

## 8. How Each User Type Signs In (`web-erp` vs `web-pos`)

| Role | App | How to Sign In | Notes |
| :--- | :--- | :--- | :--- |
| **Owner (Tenant Admin)**, **Co-Admin**, **Branch Manager**, **Accountant**, **Purchasing**, **HR & Payroll**, **Sales Staff**, **Project Staff** | **Web ERP** (`/login`) | **Email Sign-In** tab: enter **Work email** + **Password** (+ 2FA TOTP code if active), click **Sign In to Workspace** | Managers and Admins can also sign in to **Web POS** (`/login`, **Manager / Admin Email** tab) to pair register devices, authorize supervisor actions, or open/close emergency shifts. |
| **Warehouse Staff** | **Web ERP** (`/login`) | **Staff ID** tab: enter **Workspace Code / Tenant Slug**, **Username / Staff ID**, and **Password** (or **Email Sign-In** if registered with email) | Opens the Web ERP dashboard and warehouse modules directly; no personal email required. |
| **POS Cashier** | **Web POS** (`/login`) | **Cashier Staff ID** tab: enter **Workspace Slug**, **Cashier Staff ID**, select **6-Digit POS PIN** or **Account Password**, and click **Sign In as Cashier** | Cashiers can also sign in via the Web ERP **Staff ID** tab and get redirected to `/pos/register` with a one-time ticket. A Manager/Admin must pair the terminal first (or use `SANDBOX-POS-01` during Trial). If the network drops on a signed-in terminal, cashiers can switch via the **Switch Cashier Offline** panel using their local 6-digit PIN. |

---

## 9. Workspace Subscription Statuses

Your subscription status controls user access and displays a status card in the sidebar:

| Status | Access Impact & Details | Duration / Transition |
| :--- | :--- | :--- |
| **Trial** (`TRIAL`) | Full 14-day trial access (max 1 unit, 1 branch; all 4 business models and 6 add-ons unlocked). | Moves automatically to **Read-Only** after 14 days. |
| **Active** (`ACTIVE`) | Normal active access within plan quotas (`Basic`, `Business`, `Enterprise`, or `Custom`). | Continues while payments remain current. |
| **Grace Period** (`GRACE_PERIOD`) | Invoice is past due. The sidebar displays **Payment overdue / Grace Period** with a **Pay now** button. Daily operations continue normally. | Lasts **7 days** before downgrading to **Read-Only**. |
| **Read-Only** (`SUSPENDED_READ_ONLY`) | The sidebar displays **Subscription suspended**. All accounts can view data and export reports; new submissions and approvals are locked. Exceptions remain open for clearing queues (*Reject* / *Request Changes*), closing open POS shifts, importing POS backups, and opening Billing and Security. | Lasts **30 days** (from Trial) or **60 days** (from paid plans) before moving to **Hard Suspended**. |
| **Hard Suspended** (`HARD_SUSPENDED`) | All branch roles are blocked from signing in and viewing data. Only **Tenant Admin** and **Co-Admin** can access **RECOVERY ROUTES** (**Billing & Restore**, **Units & Branches**, **POS Backup & Quarantine**, **Account Security**). Once payment settles, all branches reactivate automatically with zero data loss. | Data deletion is scheduled **+30 days** after entering this state (Trial) or **+90 days** with *cold storage* archive (paid). |

---

← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
