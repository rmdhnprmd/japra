# HR & Payroll

## 1. Who You Are

You manage branch human resources and prepare monthly payroll. Your core duties cover maintaining staff profiles, recording and verifying attendance and overtime, scheduling work shifts, processing leave requests, and preparing monthly payroll run drafts.

This guide covers the default permissions for the **HR & Payroll** role. The Owner (*Tenant Admin*) or Co-Admin can customize your permissions in workspace role settings.

## 2. How to Sign In

- Open the ERP web app (`web-erp`) at `/login`.
- Select the **Email Sign-In** tab, then enter your work email and password.
- If your organization enforces two-factor authentication (2FA), enter the 6-digit code from your authenticator app.
- Sign in with email only; the **Staff ID** tab serves POS Cashiers and Warehouse Staff without email, and the cashier app (`web-pos`) is restricted to POS roles.

## 3. What You See in the Menu

Sidebar menus appear dynamically based on your role permissions and active branch modules.

| Menu | Sub-menu | Purpose |
| :--- | :--- | :--- |
| **My Submissions** | **Active** (`/approvals?tab=my_submissions`) | Track your submissions awaiting action from others. |
| **My Submissions** | **History** (`/approvals?tab=history`) | View your past submissions and their outcomes. |
| **Dashboard** (`/dashboard`) | — | View a branch operational summary tailored to your role. |
| **HR & Payroll** | **Staff & Compensation** (`/hr/staff`) | Manage employee profiles, regular staff base salaries, bank accounts, PTKP tax status, and the encrypted tax vault (NIK/NPWP). |
| **HR & Payroll** | **Attendance** (`/hr/attendance`) | Record daily attendance and overtime hours, and verify attendance logs. |
| **HR & Payroll** | **Work Shifts** (`/hr/shifts`) | Schedule work shifts for branch staff. |
| **HR & Payroll** | **Leave Requests** (`/hr/leave`) | Submit staff leave requests and approve or reject requests from others. |
| **HR & Payroll** | **Payroll Runs** (`/hr/payroll`) | Create monthly payroll run drafts and click **Submit Batch** for verification. |
| **Projects & Timesheets** *(Add-on, Business+ plans)* | **Projects** (`/projects`) | View branch projects in read-only mode. Appears only when the **Projects & Timesheets** add-on is active on a plan above Basic. |
| **Projects & Timesheets** *(Add-on, Business+ plans)* | **Timesheets** (`/projects/timesheets`) | View approved project work hours on the **Timesheets Summary (Read-Only)** tab before calculating payroll or overtime. |

> [!NOTE]
> During a workspace **Grace Period**, you can work normally while a billing reminder appears in the sidebar. If the status becomes **Subscription suspended** (*Read-Only*) or **Account hard-suspended**, all create, edit, and submit actions are disabled.

## 4. Core Workflows

### A. Managing Staff & Compensation

Open **HR & Payroll → Staff & Compensation** (`/hr/staff`).

1. To register a new employee, click **Add Employee**.
2. Enter the basic profile: **Employee Code** (leave blank to auto-generate as `EMP-...`), **Full Name**, **Job Title**, **Department**, **Employment Type** (`Permanent`, `Contract`, `Probation`, or `Part-Time`), **Annual Leave Quota (Days)**, **Contact Email**, and **Phone / WhatsApp**.
3. Under **Compensation, Bank, & Encrypted Tax Vault**, enter **Monthly Base Salary (IDR)**, **PTKP Status**, **Bank Code**, **Bank Account Number**, **Account Holder Name**, **New NIK**, and **New NPWP** (stored encrypted).
4. To update an existing employee, click the action menu (`⋮`) on their row and select **Edit**.
5. To enforce privacy and Segregation of Duties (**SoD**), the system hides and locks your own salary, **Executive Officer** salaries (Branch Manager, Accountant, other HR & Payroll staff, active Deputies, or executive-flagged staff), and **Owner / Co-Admin** salaries (shown as `Redacted (Self / Executive)`).

### B. Recording & Verifying Attendance

Open **HR & Payroll → Attendance** (`/hr/attendance`).

1. In the **Record Attendance** panel, select **Employee**, **Date**, and **Status** (`Present`, `Late`, `Half Day`, `Sick`, `Leave`, or `Absent`), then enter **Overtime (Hours)** if applicable.
2. Click **Record** to save. The entry enters the table as `Pending Verification`.
3. To verify attendance recorded by a manager or colleague, click **Verify** on a `Pending Verification` row. Under the SoD self-approval guard, you must ask another authorized user to verify entries you recorded yourself.

### C. Scheduling Work Shifts

Open **HR & Payroll → Work Shifts** (`/hr/shifts`).

1. In the **Assign Employee Shift** panel, select **Employee** and **Date**.
2. Enter **Shift Name** (for example, `Morning Shift`), **Start** time, and **End** time.
3. Click **Assign** to save the shift to the branch schedule.

### D. Managing Leave Requests

Open **HR & Payroll → Leave Requests** (`/hr/leave`).

1. To submit a leave request for a branch employee, fill out **Submit Leave Request**: select **Employee** (which displays their remaining annual leave quota), select **Leave Type** (`Annual`, `Sick`, `Unpaid`, `Maternity`, or `Emergency`), enter **Start Date**, **End Date**, and **Reason**, then click **Submit**. The request starts in `PENDING` status.
2. To process a `PENDING` request for another staff member (neither your own request nor one you submitted), click **Approve** or **Reject**.
3. When an `Annual` leave request reaches `APPROVED`, the employee's remaining annual leave quota decreases automatically by the number of leave days.

### E. Creating Payroll Run Drafts & Triggering Approvals

Open **HR & Payroll → Payroll Runs** (`/hr/payroll`).

1. In the **Run Monthly Payroll (Auto-Split Regular, Executive, & Owner)** card:
   - Select **Payroll Period (YYYY-MM)**.
   - Choose **Default PPh 21 Mode**: `NET (Deducted from Employee)` or `GROSS_UP (Employer-Borne Tax Allowance)`.
   - Configure the optional checkboxes:
     - **Auto-calculate BPJS Kesehatan & Ketenagakerjaan (Employee + Employer)** to compute BPJS contributions automatically.
     - **Auto-deduct employee shortage claims (PP 36/2021 cap ≤ 50% gross)** to deduct cashier shortage claims automatically, capped at 50% of gross pay under PP 36/2021.
     - **Include Owner / Director sub-batch (OWNER_PAYROLL)** to generate the Owner/Director sub-batch in the same period.
   - Add **Run Notes** if needed, then click **Create Payroll Draft**.
2. The system automatically splits the payroll run into up to three `DRAFT` sub-batches:
   - **REGULAR_STAFF** (`PAY-REG-...`): regular branch staff. This sub-batch appears in your **Payroll Runs** list for review (unless it includes your own salary).
   - **EXECUTIVE_OFFICER** (`PAY-EXEC-...`): Branch Manager, Accountant, HR & Payroll, active Deputy, or staff flagged as executives by the Owner.
   - **OWNER_PAYROLL** (`PAY-OWN-...`): Owner (*Tenant Admin*) or Co-Admin.
   - *Privacy rule*: Once created, non-admin roles see only the **REGULAR_STAFF** sub-batch; **EXECUTIVE_OFFICER** and **OWNER_PAYROLL** remain hidden and accessible only to the **Owner / Co-Admin**.
3. Review gross pay, PPh 21, BPJS, shortage claim deductions, and net pay on the **REGULAR_STAFF** card, then click **Submit Batch**.
4. After submission, the batch advances through three stages:
   - **Stage 1 — Verification (Accountant)**: When the branch has an independent **Branch Accountant**, the status becomes `SUBMITTED`. The Accountant checks the figures and clicks **Accountant Verify → Approval**, changing the status to `VERIFIED` and routing it to **Approvals → Payroll final**. *(If no independent Accountant exists at the branch, the system escalates the batch straight to the Owner's approval inbox with an SoD flag.)*
   - **Stage 2 — Final Approval (Owner / Co-Admin)**: The Owner or Co-Admin opens **Approvals → Payroll final** to approve the batch (`APPROVED_FOR_DISBURSEMENT`) or reject it (`REJECTED`) so you can fix and resubmit it. For `OWNER_PAYROLL` when only one active Owner exists, *Strict* SoD requires a 256-bit Secondary Oversight / External Auditor sign-off (`AWAITING_AUDITOR_SIGN_OFF`), whereas *Light* SoD uses the Owner's 6-digit Online PIN and sends an auditor email alert.
   - **Stage 3 — Disbursement & GL Posting (Accountant / Owner)**: Once `APPROVED_FOR_DISBURSEMENT`, the **Branch Accountant** (for `REGULAR_STAFF`) or **Owner / Co-Admin** clicks **Disburse Payroll & Post GL**, selects the cash/bank account and payment channel (`XenPayouts Batch` or `Manual Bank Transfer`), disburses salaries, and posts the General Ledger (**GL**) journal automatically. If any transfer fails in `XenPayouts Batch`, the status becomes `PARTIALLY_FAILED_DISBURSEMENT` and can be retried via **Retry Failed Payouts**.

## 5. Handoffs With Other Roles

- **Before You**:
  - **Owner / Co-Admin** invites workspace members and assigns your role and branch.
  - **Branch Manager** may record daily attendance, assign shifts, or submit staff leave requests in the same branch.
  - **Project Staff** submit project timesheets; once approved, you review total hours on **Timesheets Summary (Read-Only)**.
- **After You**:
  - **Accountant** verifies the `REGULAR_STAFF` sub-batch (**Accountant Verify → Approval**) and disburses approved salaries (**Disburse Payroll & Post GL**).
  - **Owner / Co-Admin** approves `REGULAR_STAFF` in **Approvals → Payroll final**, and handles `EXECUTIVE_OFFICER` and `OWNER_PAYROLL` end-to-end.

## 6. Why Can't I…?

- **Q:** Why are salaries for Branch Managers, Accountants, other HR staff, Owners, and myself hidden?
  - **A:** JapraERP enforces compensation privacy and SoD isolation. Only the **Owner / Co-Admin** can view or manage executive/owner salaries and the `EXECUTIVE_OFFICER` and `OWNER_PAYROLL` sub-batches.
- **Q:** Why don't **Accountant Verify → Approval** and **Disburse Payroll & Post GL** appear on **Payroll Runs**?
  - **A:** Under SoD rules, the payroll drafter (**HR & Payroll**) is separated from verification and disbursement. The **Accountant** verifies regular staff batches, the **Owner / Co-Admin** grants final approval, and the **Accountant** (for regular staff) or **Owner / Co-Admin** disburses funds.
- **Q:** Why can't I approve my own leave request or verify attendance I recorded?
  - **A:** The system blocks self-approval to enforce SoD. Ask a **Branch Manager** or another **HR & Payroll** user to verify those attendance entries or decide on your leave request.
- **Q:** Why is **Reset Credentials** missing from the action menu in **Staff & Compensation**?
  - **A:** Resetting passwords or 6-digit POS PINs for non-email staff (POS Cashiers and Warehouse Staff) is restricted to that branch's **Branch Manager** (via 6-digit POS PIN) or the **Owner / Co-Admin** (via Online PIN).
- **Q:** Why is **Projects & Timesheets** missing from my sidebar?
  - **A:** **Projects & Timesheets** is an add-on module available only on plans above Basic when enabled for your branch.

## 7. Tips & Common Mistakes

- Complete every employee's **Monthly Base Salary (IDR)**, **PTKP Status**, **Bank Code**, **Bank Account Number**, and **NIK/NPWP** before clicking **Create Payroll Draft** so PPh 21, BPJS, and bank payouts calculate cleanly.
- Ensure an independent reviewer verifies all overtime attendance logs before you draft month-end payroll.
- If your branch lacks a **Branch Accountant**, notify the **Owner** right after clicking **Submit Batch**, as the system routes the batch straight to the Owner's **Approval Inbox**.
- If the Owner marks a batch `REJECTED`, fix the underlying employee data and click **Submit Batch** again on that batch card.

---
← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
