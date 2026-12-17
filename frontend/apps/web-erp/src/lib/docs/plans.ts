import type { DocsLocale, LocalizedValue } from "./types";

export type PlanBadgeTier = "all" | "business-plus" | "enterprise";

export interface PlanOverviewTier {
  readonly id: "basic" | "business" | "enterprise";
  readonly badgeTier: PlanBadgeTier;
  readonly name: LocalizedValue<string>;
  readonly tagline: LocalizedValue<string>;
  readonly quota: LocalizedValue<string>;
  readonly highlights: LocalizedValue<readonly string[]>;
  readonly featured?: boolean;
}

export interface MatrixModulePlanBadge {
  readonly tier: PlanBadgeTier;
  readonly prefixPlus?: boolean;
  readonly tooltip: LocalizedValue<string>;
}

export interface InlinePlanBadgeMatch {
  readonly tier: PlanBadgeTier;
  readonly isAddon: boolean;
  readonly rawText: string;
}

export const PLAN_BADGE_LABELS: Record<
  PlanBadgeTier,
  LocalizedValue<{ full: string; compact: string; title: string }>
> = {
  all: {
    en: {
      full: "All Plans",
      compact: "All",
      title: "Included on Trial, Basic (UMKM), Business & Enterprise",
    },
    id: {
      full: "Semua Paket",
      compact: "Semua",
      title: "Tersedia di Trial, Basic (UMKM), Business & Enterprise",
    },
  },
  "business-plus": {
    en: {
      full: "Business+",
      compact: "Biz+",
      title: "Requires Business, Enterprise, Custom, or 14-day Trial",
    },
    id: {
      full: "Business+",
      compact: "Biz+",
      title: "Tersedia di paket Business, Enterprise, Custom, atau Trial 14 hari",
    },
  },
  enterprise: {
    en: {
      full: "Enterprise",
      compact: "Ent",
      title: "Requires Enterprise or Custom plan",
    },
    id: {
      full: "Enterprise",
      compact: "Ent",
      title: "Tersedia di paket Enterprise atau Custom",
    },
  },
};

export const PLAN_OVERVIEW_TIERS: readonly PlanOverviewTier[] = [
  {
    id: "basic",
    badgeTier: "all",
    name: {
      en: "Basic (UMKM / SMB)",
      id: "Basic (UMKM / SMB)",
    },
    tagline: {
      en: "Retail & Service Essentials",
      id: "Operasional Inti Retail & Jasa",
    },
    quota: {
      en: "Up to 2 Units (Retail & Services) · 4 Branches · 2 POS / branch",
      id: "Maks. 2 Unit (Retail & Jasa) · 4 Cabang · 2 POS / cabang",
    },
    highlights: {
      en: [
        "All Core ERP modules (Sales, Invoices, AR Receipts/DP/2115 Credit/Refund, Purchasing PR/RFQ/PO/GRN/Bills/Debit Notes/AP Payments/1125 Credit, Inventory + Adjustments/Replenishment/Valuation, Finance + Cash Flow & CSV/PDF, HR & Payroll, Approvals)",
        "72-hour Offline POS add-on",
        "8 built-in roles",
        "Light SoD & 1-Approver Fast Setup for UMKM",
        "Standard ticket support",
      ],
      id: [
        "Semua modul Core ERP (Sales, Invoice, AR Receipt/DP/Kredit 2115/Refund, Purchasing PR/RFQ/PO/GRN/Bill/Debit Note/AP Payment/Kredit 1125, Inventory + Adjustments/Replenishment/Valuation, Finance + Cash Flow & CSV/PDF, HR & Payroll, Approvals)",
        "Add-on Offline POS hingga 72 jam",
        "8 role bawaan (Built-in)",
        "Profil Light SoD & mode cepat 1-Approver untuk UMKM",
        "Dukungan tiket standar",
      ],
    },
  },
  {
    id: "business",
    badgeTier: "business-plus",
    featured: true,
    name: {
      en: "Business",
      id: "Business",
    },
    tagline: {
      en: "Multi-Branch & Full Add-ons",
      id: "Multi-Cabang & Semua Add-on",
    },
    quota: {
      en: "Up to 3 Units (4 types) · 9 Branches · 5 POS / branch",
      id: "Maks. 3 Unit (4 tipe) · 9 Cabang · 5 POS / cabang",
    },
    highlights: {
      en: [
        "Everything in Basic + all 6 Add-ons (Manufacturing BOM/WO, Projects & Timesheets, CRM & Loyalty, Asset & Maintenance, Sales Channels, POS)",
        "Warehouse Advanced (Batch, Expiry & Bins)",
        "Multi-Currency & Inter-branch Consolidation",
        "Custom Roles, 24 SoD Rules & Multi-Tier Approvals",
        "Fast CSV Audit Log Export & Priority Support",
      ],
      id: [
        "Semua fitur Basic + 6 Add-on (Manufacturing BOM/WO, Projects & Timesheets, CRM & Loyalty, Asset & Maintenance, Sales Channels, POS)",
        "Warehouse Advanced (Batch, Expiry & Bins)",
        "Multi-Currency & Konsolidasi Antar-cabang",
        "Custom Roles, 24 Aturan SoD & Approval Multi-Tier",
        "Ekspor CSV Activity Log & Priority Support",
      ],
    },
  },
  {
    id: "enterprise",
    badgeTier: "enterprise",
    name: {
      en: "Enterprise / Custom",
      id: "Enterprise / Custom",
    },
    tagline: {
      en: "Corporate & Custom Governance",
      id: "Korporasi & Tata Kelola Kustom",
    },
    quota: {
      en: "Contract-sized Business Units, Branches & POS devices",
      id: "Kuota Unit Bisnis, Cabang & perangkat POS sesuai kontrak",
    },
    highlights: {
      en: [
        "Everything in Business across all unit types",
        "REST API, Webhooks & Enterprise SSO (Google, Entra ID, Okta)",
        "Scheduled CSV/XLSX exports & Compliance Audit",
        "24/7 Priority Support (SLA ≤ 1 hour)",
        "Custom tier: custom industry modules, SIEM/S3 Audit Streaming, BYOK KMS & Dedicated Account Manager",
      ],
      id: [
        "Semua fitur Business di seluruh tipe unit usaha",
        "REST API, Webhooks & Enterprise SSO (Google, Entra ID, Okta)",
        "Ekspor CSV/XLSX terjadwal & Audit Kepatuhan",
        "Dukungan Prioritas 24/7 (SLA ≤ 1 jam)",
        "Opsi Custom: modul industri khusus, SIEM/S3 Audit Streaming, BYOK KMS & Dedicated Account Manager",
      ],
    },
  },
];

/**
 * Returns one or more plan availability badges for a row in the Role vs Module matrix.
 */
export function getMatrixModulePlanBadges(
  moduleName: string
): readonly MatrixModulePlanBadge[] {
  const normalized = moduleName.trim().toLowerCase();

  if (normalized.startsWith("add-on:")) {
    return [
      {
        tier: "business-plus",
        tooltip: {
          en: "Add-on module on Business, Enterprise, Custom, or Trial",
          id: "Modul add-on di paket Business, Enterprise, Custom, atau Trial",
        },
      },
    ];
  }

  if (normalized.includes("workspace")) {
    return [
      {
        tier: "all",
        tooltip: {
          en: "Core workspace settings on all plans",
          id: "Pengaturan workspace inti di semua paket",
        },
      },
      {
        tier: "business-plus",
        prefixPlus: true,
        tooltip: {
          en: "Custom Roles & CSV Audit Export require Business+",
          id: "Custom Role & Ekspor CSV Activity Log butuh Business+",
        },
      },
      {
        tier: "enterprise",
        prefixPlus: true,
        tooltip: {
          en: "REST API, Webhooks & Enterprise SSO require Enterprise",
          id: "REST API, Webhooks & Enterprise SSO butuh Enterprise",
        },
      },
    ];
  }

  if (normalized.includes("inventory")) {
    return [
      {
        tier: "all",
        tooltip: {
          en: "Core Inventory on all plans",
          id: "Inventori inti di semua paket",
        },
      },
      {
        tier: "business-plus",
        prefixPlus: true,
        tooltip: {
          en: "Warehouse Advanced (Batch, Expiry & Bins) requires Business+",
          id: "Warehouse Advanced (Batch, Expiry & Bins) butuh Business+",
        },
      },
    ];
  }

  if (normalized.includes("finance")) {
    return [
      {
        tier: "all",
        tooltip: {
          en: "Core Finance & GL on all plans",
          id: "Keuangan & GL inti di semua paket",
        },
      },
      {
        tier: "business-plus",
        prefixPlus: true,
        tooltip: {
          en: "Multi-Currency & Inter-branch Consolidation require Business+",
          id: "Multi-Currency & Konsolidasi Antar-cabang butuh Business+",
        },
      },
    ];
  }

  return [
    {
      tier: "all",
      tooltip: {
        en: "Included on all plans (Basic, Business, Enterprise, Trial)",
        id: "Tersedia di semua paket (Basic, Business, Enterprise, Trial)",
      },
    },
  ];
}

/**
 * Matches concise parenthetical italic plan tags like `*(Add-on, paket Business+)*`
 * or `*(Business+)*` while leaving longer narrative italics untouched.
 */
export function parseInlinePlanBadge(
  italicText: string
): InlinePlanBadgeMatch | null {
  const trimmed = italicText.trim();
  if (trimmed.length === 0 || trimmed.length > 48) {
    return null;
  }
  if (!trimmed.startsWith("(") || !trimmed.endsWith(")")) {
    return null;
  }

  const inner = trimmed.slice(1, -1).trim().toLowerCase();

  if (inner.includes("business+") || inner.includes("non-basic")) {
    return {
      tier: "business-plus",
      isAddon: inner.includes("add-on"),
      rawText: italicText,
    };
  }

  if (
    inner.includes("enterprise") &&
    !inner.includes("trial") &&
    !inner.includes("basic")
  ) {
    return {
      tier: "enterprise",
      isAddon: false,
      rawText: italicText,
    };
  }

  if (
    inner.includes("trial & basic") ||
    inner.includes("add-on pos") ||
    inner.includes("pos add-on")
  ) {
    return {
      tier: "all",
      isAddon: true,
      rawText: italicText,
    };
  }

  return null;
}

export type { DocsLocale };
