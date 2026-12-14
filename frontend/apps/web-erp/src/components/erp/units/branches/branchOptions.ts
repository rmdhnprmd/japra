export const BRANCH_TIMEZONES = [
  { value: "Asia/Jakarta", label: "WIB — Asia/Jakarta" },
  { value: "Asia/Makassar", label: "WITA — Asia/Makassar" },
  { value: "Asia/Jayapura", label: "WIT — Asia/Jayapura" },
] as const;

export const BRANCH_TAX_SCHEMES = [
  { value: "PPN", label: "PPN", createLabel: "PPN" },
  { value: "PB1", label: "PB1", createLabel: "PB1 (Restaurant/Hospitality)" },
  { value: "NONE", label: "Tax-Exempt", createLabel: "Tax-Exempt" },
] as const;

export interface BranchAddonModuleOption {
  readonly code: string;
  readonly label: string;
  readonly allowedOnBasic: boolean;
}

export const BRANCH_ADDON_MODULES: readonly BranchAddonModuleOption[] = [
  { code: "POS", label: "Point of Sale", allowedOnBasic: true },
  { code: "MANUFACTURING_BOM_WO", label: "Manufacturing (BOM & WO)", allowedOnBasic: false },
  { code: "PROJECTS", label: "Projects & Timesheets", allowedOnBasic: false },
  { code: "CRM", label: "CRM & Loyalty", allowedOnBasic: false },
  { code: "ASSET_MAINTENANCE", label: "Asset & Maintenance", allowedOnBasic: false },
  { code: "SALES_CHANNELS", label: "Sales Channels", allowedOnBasic: false },
];

export const BRANCH_ADDON_MODULE_CODES = new Set<string>(
  BRANCH_ADDON_MODULES.map((m) => m.code),
);

const UNIT_CATALOG_DEFAULTS: Record<
  string,
  { readonly coreModules: readonly string[]; readonly defaultAddons: readonly string[] }
> = {
  SERVICES: {
    coreModules: ["APPROVALS", "DASHBOARD", "SALES_SERVICES", "PURCHASING_NON_STOCK", "FINANCE", "HR_PAYROLL"],
    defaultAddons: ["PROJECTS", "CRM"],
  },
  MANUFACTURING: {
    coreModules: ["APPROVALS", "DASHBOARD", "SALES", "PURCHASING", "INVENTORY", "FINANCE", "HR_PAYROLL"],
    defaultAddons: ["MANUFACTURING_BOM_WO", "ASSET_MAINTENANCE"],
  },
  AGENCY: {
    coreModules: ["APPROVALS", "DASHBOARD", "SALES_MILESTONE", "PURCHASING_SERVICES", "FINANCE", "HR_PAYROLL"],
    defaultAddons: ["PROJECTS", "CRM"],
  },
  RETAIL: {
    coreModules: ["APPROVALS", "DASHBOARD", "SALES", "PURCHASING", "INVENTORY", "FINANCE", "HR_PAYROLL"],
    defaultAddons: ["POS", "CRM", "SALES_CHANNELS"],
  },
};

export function getUnitCatalogDefaults(unitType: string): {
  coreModules: readonly string[];
  defaultAddons: readonly string[];
} {
  return UNIT_CATALOG_DEFAULTS[unitType.trim().toUpperCase()] ?? UNIT_CATALOG_DEFAULTS.RETAIL;
}

export function splitBranchModules(activeModules: readonly string[]): {
  coreModules: string[];
  addonModules: string[];
} {
  const coreModules: string[] = [];
  const addonModules: string[] = [];
  const seen = new Set<string>();

  for (const mod of activeModules) {
    const code = mod.trim().toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    if (BRANCH_ADDON_MODULE_CODES.has(code)) {
      addonModules.push(code);
    } else {
      coreModules.push(code);
    }
  }

  return { coreModules, addonModules };
}

export function mergeBranchModules(
  coreModules: readonly string[],
  addonModules: readonly string[],
): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();

  for (const mod of [...coreModules, ...addonModules]) {
    const code = mod.trim().toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    merged.push(code);
  }

  return merged;
}
