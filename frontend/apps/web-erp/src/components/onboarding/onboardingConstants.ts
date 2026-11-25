import type { BusinessUnitType, EntityType, ManagerLimitPreset } from "@japra/api-contract";
import type { OnboardingFormState } from "./onboardingTypes";

export const STEP_LABELS: Record<number, string> = {
  1: "Legalitas, Profil SoD & PIN",
  2: "Unit Bisnis & Jenis Usaha",
  3: "Cabang Pertama & Timezone",
  4: "Modul & Peran Aktif",
  5: "Batas Manajer & SLA",
  6: "Undang Tim Cabang",
  7: "Ringkasan & Peluncuran",
};

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Jakarta", label: "Asia/Jakarta (WIB)" },
  { value: "Asia/Makassar", label: "Asia/Makassar (WITA)" },
  { value: "Asia/Jayapura", label: "Asia/Jayapura (WIT)" },
] as const;

export const ENTITY_TYPE_OPTIONS: ReadonlyArray<{ type: EntityType; subtitle: string }> = [
  { type: "UMKM", subtitle: "Default LIGHT SoD" },
  { type: "CV", subtitle: "Default STRICT SoD" },
  { type: "PT", subtitle: "Terkunci STRICT SoD" },
];

export const BUSINESS_UNIT_OPTIONS: ReadonlyArray<{
  code: BusinessUnitType;
  title: string;
  description: string;
}> = [
  {
    code: "RETAIL",
    title: "Dagang / Retail",
    description: "Ritel, grosir, minimarket, F&B, distribusi fisik",
  },
  {
    code: "SERVICES",
    title: "Jasa",
    description: "Klinik, bengkel servis, perawatan, layanan profesional",
  },
  {
    code: "MANUFACTURING",
    title: "Manufaktur",
    description: "Pabrikasi, perakitan, BOM & Work Orders",
  },
  {
    code: "AGENCY",
    title: "Agensi / Proyek",
    description: "Konsultan, agensi kreatif, kontraktor & timesheets",
  },
];

export const MANAGER_LIMIT_PRESETS: ReadonlyArray<{
  code: ManagerLimitPreset;
  title: string;
  description: string;
}> = [
  {
    code: "CONSERVATIVE",
    title: "Konservatif",
    description: "Batas Rp 5 jt → Hard Cap Rp 25 jt",
  },
  {
    code: "MODERATE",
    title: "Sedang (Rekomendasi)",
    description: "Batas Rp 10 jt → Hard Cap Rp 50 jt",
  },
  {
    code: "FLEXIBLE",
    title: "Longgar",
    description: "Batas Rp 25 jt → Hard Cap Rp 125 jt",
  },
  {
    code: "CONFIGURE_LATER",
    title: "Atur Nanti",
    description: "Terapkan Sedang (Rp 10 jt / Rp 50 jt)",
  },
];

export const BRANCH_ROLE_OPTIONS = [
  { value: "CASHIER", label: "POS Cashier" },
  { value: "WAREHOUSE_STAFF", label: "Warehouse Staff" },
  { value: "BRANCH_MANAGER", label: "Branch Manager" },
  { value: "ACCOUNTANT", label: "Branch Accountant" },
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
    unitName: "Unit Bisnis Utama",
    unitType: "RETAIL",
  },
  step3: {
    branchName: "Cabang Utama - Jakarta",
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
    inviteStaffId: "KASIR-01",
    inviteRole: "CASHIER",
    invitePosPin: "123456",
  },
};

