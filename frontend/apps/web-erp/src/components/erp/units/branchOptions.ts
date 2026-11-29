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
