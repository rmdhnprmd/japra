export type HeroRoleId =
  | "tenant_admin"
  | "branch_manager"
  | "accountant"
  | "hr"
  | "pos_cashier"
  | "warehouse"
  | "purchasing"
  | "sales"
  | "project"
  | "super_admin";

export type HeroRoleNode = {
  id: HeroRoleId;
  label: string;
  shortLabel: string;
  scope: string;
  defaultFlowId: string;
  tint: "lavender" | "mint" | "peach" | "sky";
};

export type HeroWorkflow = {
  id: string;
  label: string;
  coreTag: string;
  routeSummary: string;
  activeRoles: readonly HeroRoleId[];
  primaryRole: HeroRoleId;
  report: {
    docCode: string;
    context: string;
    metric: string;
    subMetric: string;
    bars: readonly [number, number, number, number, number, number];
    lines: readonly [string, string];
    statusBadge: string;
  };
};

export type CapabilityDialItem = {
  title: string;
  detail: string;
  tag: string;
};

export type ModuleTint = "lavender" | "mint" | "peach" | "sky";

export type ModuleItem = {
  code: string;
  title: string;
  body: string;
  metric: string;
  tint: ModuleTint;
  featured?: boolean;
};

export type Testimonial = {
  name: string;
  role: string;
  company: string;
  quote: string;
  tint: ModuleTint;
};

export type SocialProof = {
  title: string;
  intro: string;
  logos: Array<{ name: string; src: string }>;
  testimonials: Testimonial[];
};

export type PlanInterest = "enterprise" | "custom" | "general";

export type PricingRowLabel =
  | "Unit & Branch Quota"
  | "Active POS Quota"
  | "Business Unit Types"
  | "Core ERP Modules"
  | "Add-on Modules"
  | "Offline POS Mode"
  | "SoD & Approval Controls"
  | "Audit Export & API"
  | "Support & SLA";

export type PricingTier = {
  id: "trial" | "basic" | "business" | "enterprise" | "custom";
  name: string;
  tagline: string;
  description: string;
  billingNote: string;
  checklist: string[];
  cta: { label: string; href?: string; planInterest?: PlanInterest };
  rows: Record<PricingRowLabel, string>;
};

