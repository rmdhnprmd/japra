import type { BusinessUnitType, EntityType, ManagerLimitPreset, SodProfile } from "@japra/api-contract";
import type { OnboardingFormState } from "./onboardingTypes";

export interface OnboardingStepMeta {
  step: number;
  shortLabel: string;
  title: string;
  description: string;
}

export const STEP_META: Record<number, OnboardingStepMeta> = {
  1: {
    step: 1,
    shortLabel: "Entity & PIN",
    title: "Company profile & security PIN",
    description:
      "Choose your legal entity, workspace URL, and 6-digit admin PIN.",
  },
  2: {
    step: 2,
    shortLabel: "Business Unit",
    title: "First business unit",
    description:
      "Name your primary business unit and pick its operating model.",
  },
  3: {
    step: 3,
    shortLabel: "First Branch",
    title: "First branch & timezone",
    description:
      "Set up your main location, local timezone, and optional sample data.",
  },
  4: {
    step: 4,
    shortLabel: "Modules & Roles",
    title: "Modules & branch roles",
    description:
      "Review core modules, toggle add-ons, and confirm branch roles.",
  },
  5: {
    step: 5,
    shortLabel: "Approval Limits",
    title: "Approval limits & SLAs",
    description:
      "Set manager spending limits and response times across eight governance categories.",
  },
  6: {
    step: 6,
    shortLabel: "Team Invite",
    title: "Invite your first team member",
    description:
      "Add a cashier, clerk, or manager now—or skip and test every role in Sandbox Preview.",
  },
  7: {
    step: 7,
    shortLabel: "Review & Launch",
    title: "Review & launch workspace",
    description:
      "Confirm your setup and open your workspace.",
  },
};

export const STEP_LABELS: Record<number, string> = {
  1: STEP_META[1].title,
  2: STEP_META[2].title,
  3: STEP_META[3].title,
  4: STEP_META[4].title,
  5: STEP_META[5].title,
  6: STEP_META[6].title,
  7: STEP_META[7].title,
};

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Jakarta", label: "Asia/Jakarta (WIB · UTC+7)", short: "WIB (UTC+7)" },
  { value: "Asia/Makassar", label: "Asia/Makassar (WITA · UTC+8)", short: "WITA (UTC+8)" },
  { value: "Asia/Jayapura", label: "Asia/Jayapura (WIT · UTC+9)", short: "WIT (UTC+9)" },
] as const;

export const ENTITY_TYPE_OPTIONS: ReadonlyArray<{
  type: EntityType;
  label: string;
  subtitle: string;
  badge: string;
  defaultSod: SodProfile;
  description: string;
}> = [
  {
    type: "UMKM",
    label: "Sole Proprietor",
    subtitle: "Light SoD default",
    badge: "Fast Setup",
    defaultSod: "LIGHT",
    description: "Built for owner-operated branches with single-approver speed.",
  },
  {
    type: "CV",
    label: "CV Partnership",
    subtitle: "Strict SoD default",
    badge: "Dual Control",
    defaultSod: "STRICT",
    description: "Separates makers and approvers across purchasing, stock, and finance.",
  },
  {
    type: "PT",
    label: "PT Corporation",
    subtitle: "Strict SoD locked",
    badge: "Audit Locked",
    defaultSod: "STRICT",
    description: "Enforces strict role separation and independent branch approvers.",
  },
];

export interface UnitCatalogMeta {
  coreModules: ReadonlyArray<{ code: string; label: string }>;
  defaultAddons: ReadonlyArray<{ code: string; label: string; description: string }>;
  optionalAddons: ReadonlyArray<{ code: string; label: string; description: string }>;
  defaultRoles: ReadonlyArray<{ code: string; label: string; colorVar: string }>;
}

export const BUSINESS_UNIT_OPTIONS: ReadonlyArray<{
  code: BusinessUnitType;
  title: string;
  badge: string;
  description: string;
  highlights: ReadonlyArray<string>;
}> = [
  {
    code: "RETAIL",
    title: "Retail & Trading",
    badge: "POS + Inventory",
    description: "Stores, wholesale, minimarkets, F&B outlets, and physical distribution.",
    highlights: ["Cashier POS", "Multi-Warehouse Stock", "Omnichannel Sales"],
  },
  {
    code: "SERVICES",
    title: "Professional Services",
    badge: "Projects + CRM",
    description: "Clinics, repair shops, maintenance crews, and service teams.",
    highlights: ["Service Billing", "Non-Stock Purchasing", "Optional POS"],
  },
  {
    code: "MANUFACTURING",
    title: "Manufacturing",
    badge: "BOM + Work Orders",
    description: "Assembly lines, raw material processing, and production costing.",
    highlights: ["Bill of Materials", "Work Orders", "Plant Maintenance"],
  },
  {
    code: "AGENCY",
    title: "Agency & Projects",
    badge: "Milestones + Time",
    description: "Consultancies, creative studios, contractors, and client retainers.",
    highlights: ["Milestone Billing", "Project Budgets", "Vendor Subcontracts"],
  },
];

export const UNIT_CATALOG_MAP: Record<BusinessUnitType, UnitCatalogMeta> = {
  RETAIL: {
    coreModules: [
      { code: "APPROVALS", label: "Approvals" },
      { code: "DASHBOARD", label: "Dashboard" },
      { code: "SALES", label: "Sales" },
      { code: "PURCHASING", label: "Purchasing" },
      { code: "INVENTORY", label: "Inventory" },
      { code: "FINANCE", label: "Finance & GL" },
      { code: "HR_PAYROLL", label: "HR & Payroll" },
    ],
    defaultAddons: [
      { code: "POS", label: "Cashier POS", description: "72-hour offline register with device binding" },
      { code: "CRM", label: "Customer CRM", description: "Loyalty tiers, member profiles, and B2B credit" },
      { code: "SALES_CHANNELS", label: "Sales Channels", description: "Marketplace sync and outlet price lists" },
    ],
    optionalAddons: [
      { code: "ASSET_MAINTENANCE", label: "Asset Maintenance", description: "Store equipment care and depreciation" },
    ],
    defaultRoles: [
      { code: "BRANCH_MANAGER", label: "Branch Manager", colorVar: "var(--role-branch-manager)" },
      { code: "ACCOUNTANT", label: "Accountant", colorVar: "var(--role-accountant)" },
      { code: "PURCHASING", label: "Purchasing", colorVar: "var(--role-purchasing)" },
      { code: "WAREHOUSE_STAFF", label: "Warehouse Staff", colorVar: "var(--role-warehouse)" },
      { code: "HR_PAYROLL", label: "HR & Payroll", colorVar: "var(--role-hr)" },
      { code: "CASHIER", label: "POS Cashier", colorVar: "var(--role-pos-cashier)" },
    ],
  },
  SERVICES: {
    coreModules: [
      { code: "APPROVALS", label: "Approvals" },
      { code: "DASHBOARD", label: "Dashboard" },
      { code: "SALES_SERVICES", label: "Service Sales" },
      { code: "PURCHASING_NON_STOCK", label: "Service Purchasing" },
      { code: "FINANCE", label: "Finance & GL" },
      { code: "HR_PAYROLL", label: "HR & Payroll" },
    ],
    defaultAddons: [
      { code: "PROJECTS", label: "Service Orders", description: "Job tickets, technician dispatch, and SLAs" },
      { code: "CRM", label: "Client CRM", description: "Service history, contracts, and follow-ups" },
    ],
    optionalAddons: [
      { code: "POS", label: "Front-Desk POS", description: "Walk-in checkout and receipt printing" },
      { code: "ASSET_MAINTENANCE", label: "Asset Maintenance", description: "Tool tracking and fleet calibration" },
    ],
    defaultRoles: [
      { code: "BRANCH_MANAGER", label: "Branch Manager", colorVar: "var(--role-branch-manager)" },
      { code: "ACCOUNTANT", label: "Accountant", colorVar: "var(--role-accountant)" },
      { code: "PURCHASING", label: "Purchasing", colorVar: "var(--role-purchasing)" },
      { code: "HR_PAYROLL", label: "HR & Payroll", colorVar: "var(--role-hr)" },
      { code: "SALES_STAFF", label: "Sales Staff", colorVar: "var(--role-sales)" },
      { code: "PROJECT_STAFF", label: "Service Staff", colorVar: "var(--role-project)" },
    ],
  },
  MANUFACTURING: {
    coreModules: [
      { code: "APPROVALS", label: "Approvals" },
      { code: "DASHBOARD", label: "Dashboard" },
      { code: "SALES", label: "B2B Sales" },
      { code: "PURCHASING", label: "Material Purchasing" },
      { code: "INVENTORY", label: "Plant Inventory" },
      { code: "FINANCE", label: "Cost Accounting" },
      { code: "HR_PAYROLL", label: "HR & Payroll" },
    ],
    defaultAddons: [
      { code: "MANUFACTURING_BOM_WO", label: "BOM & Work Orders", description: "Multi-level recipes, production runs, and scrap logs" },
      { code: "ASSET_MAINTENANCE", label: "Plant Maintenance", description: "Machine servicing and downtime tracking" },
    ],
    optionalAddons: [
      { code: "CRM", label: "Distributor CRM", description: "B2B accounts and credit limits" },
    ],
    defaultRoles: [
      { code: "BRANCH_MANAGER", label: "Plant Manager", colorVar: "var(--role-branch-manager)" },
      { code: "ACCOUNTANT", label: "Cost Accountant", colorVar: "var(--role-accountant)" },
      { code: "PURCHASING", label: "Procurement", colorVar: "var(--role-purchasing)" },
      { code: "WAREHOUSE_STAFF", label: "Warehouse Staff", colorVar: "var(--role-warehouse)" },
      { code: "HR_PAYROLL", label: "HR & Payroll", colorVar: "var(--role-hr)" },
      { code: "SALES_STAFF", label: "B2B Sales", colorVar: "var(--role-sales)" },
    ],
  },
  AGENCY: {
    coreModules: [
      { code: "APPROVALS", label: "Approvals" },
      { code: "DASHBOARD", label: "Dashboard" },
      { code: "SALES_MILESTONE", label: "Milestone Billing" },
      { code: "PURCHASING_SERVICES", label: "Vendor Purchasing" },
      { code: "FINANCE", label: "Project Finance" },
      { code: "HR_PAYROLL", label: "HR & Payroll" },
    ],
    defaultAddons: [
      { code: "PROJECTS", label: "Projects & Timesheets", description: "Deliverables, billable hours, and budget burn" },
      { code: "CRM", label: "Deal CRM", description: "Proposals, retainers, and client pipeline" },
    ],
    optionalAddons: [
      { code: "ASSET_MAINTENANCE", label: "Studio Gear", description: "Equipment checkouts and lifecycle logs" },
    ],
    defaultRoles: [
      { code: "BRANCH_MANAGER", label: "Practice Lead", colorVar: "var(--role-branch-manager)" },
      { code: "ACCOUNTANT", label: "Finance & Billing", colorVar: "var(--role-accountant)" },
      { code: "HR_PAYROLL", label: "People Ops", colorVar: "var(--role-hr)" },
      { code: "SALES_STAFF", label: "Account Executive", colorVar: "var(--role-sales)" },
      { code: "PROJECT_STAFF", label: "Project Lead", colorVar: "var(--role-project)" },
    ],
  },
};

export const MANAGER_LIMIT_PRESETS: ReadonlyArray<{
  code: ManagerLimitPreset;
  title: string;
  badge?: string;
  managerLimitLabel: string;
  hardCapLabel: string;
  description: string;
}> = [
  {
    code: "CONSERVATIVE",
    title: "Conservative",
    managerLimitLabel: "IDR 5,000,000",
    hardCapLabel: "IDR 25,000,000",
    description: "Tighter control. Escalates mid-size purchases to Tenant Admin.",
  },
  {
    code: "MODERATE",
    title: "Moderate",
    badge: "Recommended",
    managerLimitLabel: "IDR 10,000,000",
    hardCapLabel: "IDR 50,000,000",
    description: "Balanced daily speed. IDR 10M manager limit with IDR 50M hard cap.",
  },
  {
    code: "FLEXIBLE",
    title: "Flexible",
    managerLimitLabel: "IDR 25,000,000",
    hardCapLabel: "IDR 125,000,000",
    description: "High-volume branches. IDR 25M manager limit with IDR 125M hard cap.",
  },
  {
    code: "CONFIGURE_LATER",
    title: "Decide Later",
    managerLimitLabel: "IDR 10,000,000",
    hardCapLabel: "IDR 50,000,000",
    description: "Starts with Moderate limits and pins a reminder to your dashboard.",
  },
];

export const APPROVAL_GOVERNED_TRANSACTIONS = [
  "Purchase Orders",
  "Supplier Bills",
  "B2B Credit Sales",
  "POS Voids",
  "Stock Adjustments",
  "Finance Journals & Payroll",
  "Customer Refunds",
  "Projects & Fixed Assets",
] as const;

export const BRANCH_ROLE_OPTIONS = [
  {
    value: "CASHIER",
    label: "POS Cashier",
    authHint: "Uses Staff ID + PIN or Work Email",
    nonEmailAllowed: true,
    colorVar: "var(--role-pos-cashier)",
  },
  {
    value: "WAREHOUSE_STAFF",
    label: "Warehouse Staff",
    authHint: "Uses Staff ID + PIN or Work Email",
    nonEmailAllowed: true,
    colorVar: "var(--role-warehouse)",
  },
  {
    value: "BRANCH_MANAGER",
    label: "Branch Manager",
    authHint: "Approver role · Requires Work Email",
    nonEmailAllowed: false,
    colorVar: "var(--role-branch-manager)",
  },
  {
    value: "ACCOUNTANT",
    label: "Branch Accountant",
    authHint: "Finance role · Requires Work Email",
    nonEmailAllowed: false,
    colorVar: "var(--role-accountant)",
  },
] as const;

export const INITIAL_ONBOARDING_FORM: OnboardingFormState = {
  step1: {
    entityType: "UMKM",
    sodProfile: "LIGHT",
    isSingleApprover: true,
    legalName: "",
    displayName: "",
    slug: "",
    defaultTimezone: "Asia/Jakarta",
    onlinePin: "",
    auditorEmail: "",
    npwp: "",
  },
  step2: {
    unitName: "Main Business Unit",
    unitType: "RETAIL",
  },
  step3: {
    branchName: "Main Branch - Jakarta",
    branchCode: "BR-001",
    branchAddress: "",
    branchPhone: "",
    branchTimezone: "Asia/Jakarta",
    loadSampleData: true,
  },
  step4: {
    enabledAddons: ["POS", "CRM", "SALES_CHANNELS"],
    activeRoles: [
      "BRANCH_MANAGER",
      "ACCOUNTANT",
      "PURCHASING",
      "WAREHOUSE_STAFF",
      "HR_PAYROLL",
      "CASHIER",
    ],
  },
  step5: {
    limitPreset: "MODERATE",
    branchSla: 1,
    taSla: 1,
  },
  step6: {
    inviteName: "",
    inviteAuthMode: "staff_id",
    inviteEmail: "",
    inviteStaffId: "CASHIER-01",
    inviteRole: "CASHIER",
    invitePosPin: "123456",
  },
};
