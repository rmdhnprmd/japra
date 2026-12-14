# Project Staff

## 1. Who You Are

You execute client projects at the branch: creating and updating projects, assigning team members, defining billing milestones, uploading deliverable proof, requesting milestone billing, and recording and submitting billable and non-billable timesheets.

This guide covers the default permissions for the **Project Staff** role. The Owner (*Tenant Admin*) or Co-Admin can customize your permissions in workspace role settings.

## 2. How to Sign In

- Open the ERP web app (`web-erp`) at `/login`.
- Sign in on the **Email Sign-In** tab with your work email and password (and enter your 6-digit 2FA code if required by your organization).
- Use email sign-in only; the **Staff ID** tab serves POS Cashiers and Warehouse Staff without email, and the cashier app (`web-pos`) is restricted to POS roles.

## 3. What You See in the Menu

**Projects & Timesheets** is an add-on module excluded from the **Basic** plan; it appears in your sidebar only when enabled for your branch.

| Menu | Sub-menu | Purpose |
| :--- | :--- | :--- |
| **My Submissions** | **Active** (`/approvals?tab=my_submissions`) | Track your submissions awaiting approval (milestone billing requests and timesheets). |
| **My Submissions** | **History** (`/approvals?tab=history`) | View your past submissions and their outcomes. |
| **Dashboard** (`/dashboard`) | — | View your project operations summary. |
| **Projects & Timesheets** *(Add-on, Business+ plans)* | **Projects** (`/projects`) | Manage project lists, team members, milestones, deliverable uploads, billing requests, and the **Billing & Invoice Queue**. |
| **Projects & Timesheets** *(Add-on, Business+ plans)* | **Timesheets** (`/projects/timesheets`) | Fill out daily or weekly entries (**Timesheet Entry**), track review status, and view approved hours (**Timesheets Summary (Read-Only)**). |

> [!NOTE]
> If **Projects & Timesheets** is inactive or excluded from your workspace plan, opening `/projects` displays a locked-module notice. If the workspace enters **Subscription suspended** (*Read-Only*), you can view existing records but cannot create projects, upload deliverables, or submit timesheets.

## 4. Core Workflows

### A. Creating Projects & Assigning Team Members

Open **Projects & Timesheets → Projects** (`/projects`).

1. Click **+ New Project** to open the **New Client Project** form.
2. Enter **Project Name**, **Project Code** (optional; auto-generates as `PRJ-YYYYMM-XXXX`), select the branch (if applicable), choose **Client / Customer** and **Sales Order Reference** (if linked to a Sales Order), then enter **Contract Reference**, **Budget Hours**, **Contract Value (IDR)**, **Default Hourly Rate (IDR)**, **Start Date**, **Target Due Date**, and **Scope & Notes**.
3. Click **Create Project**. The new project starts in `PROJECT_ACTIVE` status.
4. Click a project row to open its detail page. Under **Assigned Team**, choose a member in **Assign User**, enter **Role** (for example, `CONSULTANT` or `PROJECT_MEMBER`), add an optional **Rate (IDR)** to override the project's default hourly rate, and click **Assign**.
5. Once all work finishes, click **Close Project** to set the status to `CLOSED`.

### B. Managing Milestones & Uploading Deliverables

On the **Milestones & Billing Termins** panel inside a project (`/projects`):

1. To add a milestone, enter **Milestone Title**, **Billing Amount (IDR)**, and **Due Date**, then click **+ Add Milestone**.
2. When milestone work finishes, click **Upload Deliverable** (or **Replace Proof** to update an existing file) on that milestone card.
3. In the **Attach Deliverable Proof** modal:
   - Upload a proof file (`PDF`, `PNG`, `JPG`, `DOCX`, or `ZIP`, max 5 MB) via **Choose deliverable file...**, or enter **Or Document Reference Name** (for example, `BAST-Milestone-01-Signed.pdf`).
   - Enter **Completion Progress (%)** and **Handover Notes**, then click **Upload Proof**.
   - The milestone status changes to `DELIVERABLE_UPLOADED`.
4. With deliverable proof attached, **Request Billing** becomes active. Click **Request Billing** to send the billing request to **Approval Inbox** (`BILLING_REQUESTED`).
5. A **Branch Manager** or **Owner / Co-Admin** reviews the request (**Approve Billing**, **Revision**, or **Reject**). Once `APPROVED`, the milestone moves to **Billing & Invoice Queue** for the **Accountant** to invoice.

### C. Recording & Submitting Billable Timesheets

Open **Projects & Timesheets → Timesheets** (`/projects/timesheets`), or click **Open Project Timesheets** from a project detail page.

1. Open the **Timesheet Entry** tab on the **New Weekly / Daily Timesheet** card.
2. Select **Project** (excludes `CLOSED` projects), then set **Period Start** and **Period End**.
3. Complete each activity row:
   - **Work Date**: date the work was performed.
   - **Milestone**: select a milestone or `General`.
   - **Task Title**: concise task name.
   - **Hours**: duration in `0.25` increments, from `0.25` to `24`.
   - Check **Billable** for client-billable hours, or leave unchecked (**Non-Billable**) for internal work.
   - **Mandatory Activity Notes**: concrete summary of the work output completed in that block.
4. Click **+ Add Entry Row** to add rows, and fill in **Period Summary Notes (optional)** if helpful.
5. Choose a save action at the bottom right:
   - **Save Draft**: saves as `DRAFT` so you can edit before submitting.
   - **Submit Timesheet**: saves and submits the timesheet for manager approval (`SUBMITTED`).
6. For any of your timesheets still in `DRAFT` or `REJECTED`, click **Edit** to update rows (saving back to `DRAFT`), then click **Submit** to resubmit.
7. *Unsaved changes warning*: switching tabs or navigating away before saving triggers a **Discard unsaved timesheet edits?** confirmation so you do not lose work.
8. View all `APPROVED` and `BILLED` hours on the **Timesheets Summary (Read-Only)** tab.

## 5. Handoffs With Other Roles

- **Before You**:
  - **Owner / Co-Admin** enable **Projects & Timesheets** for the branch and add team members.
  - **Sales Staff** create customers and **Sales Orders** that you can link to projects.
- **After You**:
  - **Branch Manager / Owner / Co-Admin** review and approve your timesheets (on the **Manager Review** tab at `/projects/timesheets`) and approve milestone billing requests (**Approve Billing** at `/projects` or **Approvals**).
  - **Accountant** issues commercial invoices (**Issue Invoice**) for `APPROVED` milestones via **Billing & Invoice Queue** and monitors financials in **Timesheets Summary (Read-Only)**.
  - **HR & Payroll** check **Timesheets Summary (Read-Only)** to verify approved project hours before payroll runs.

## 6. Why Can't I…?

- **Q:** Why is **Issue Invoice** missing on an `APPROVED` milestone?
  - **A:** Under Segregation of Duties (**SoD**), project executors (**Project Staff**) cannot issue **Sales Invoices** or record **AR**. Only the **Accountant** (or an **Owner / Co-Admin** with invoicing rights) sees **Issue Invoice**.
- **Q:** Why can't I approve **Request Billing** or a **Timesheet** that I submitted?
  - **A:** JapraERP blocks self-approval. **Approve Billing** is disabled on the milestone card, and the timesheet shows **Self-Approval Blocked**. A **Branch Manager** or **Owner / Co-Admin** who did not submit the item must approve it.
- **Q:** Why is **Request Billing** missing on a milestone?
  - **A:** You must upload deliverable proof (**Upload Deliverable**) before the system enables **Request Billing**.
- **Q:** Why is **Projects & Timesheets** missing from my sidebar?
  - **A:** It is an add-on module excluded from the **Basic** plan and shown only when enabled for your branch. Contact your **Owner / Co-Admin** to activate it.
- **Q:** Why can't I open Sales, Purchasing, Finance, or HR & Payroll menus?
  - **A:** Default **Project Staff** permissions cover only projects and timesheets, isolating commercial, finance, and HR modules under SoD.

## 7. Tips & Common Mistakes

- Double-check **Billable** versus **Non-Billable** on every timesheet row before clicking **Submit Timesheet**, because that flag drives billable project totals.
- Write specific **Mandatory Activity Notes** stating concrete outputs so your **Branch Manager** approves timesheets without requesting revisions.
- Upload deliverable proof (such as a client-signed BAST) promptly after finishing a milestone so **Request Billing** and **Accountant** invoicing stay on schedule.
- Click **Save Draft** before navigating away so your timesheet entries are preserved.

---
← Back to [Table of Contents](README.md) · See also [Cross-Role Workflows](alur-lintas-role.md)
